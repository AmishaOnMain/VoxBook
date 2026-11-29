from dataclasses import dataclass
import re
from typing import List, Optional

from app.services.document_cleaner import CleanedPage
from app.services.pdf_service import ExtractedDocument


CHAPTER_HEADING_RE = re.compile(
    r"^(?:(?:chapter|part|section|unit|module|lesson|prologue|epilogue|preface|introduction|conclusion|appendix)"
    r"(?:\s+(?:\d+|[ivxlcdm]+|[a-z]+))?(?:\s*[:.\-–—]\s*.*)?)$",
    re.IGNORECASE,
)

NUMBERED_HEADING_RE = re.compile(r"^(?:\d{1,2})\.\s+[A-Z][A-Za-z0-9 ,;:'\"()\-]{2,80}$")


@dataclass
class DetectedChapter:
    chapter_number: int
    title: str
    start_page: int
    end_page: int
    extracted_text: str


def _infer_title_from_pages(cleaned_pages: List[CleanedPage], fallback_filename: str) -> str:
    for page in cleaned_pages[:3]:
        if not page.text:
            continue
        first_para = page.text.split("\n\n")[0].strip()
        if 3 <= len(first_para) <= 120 and not first_para.endswith("."):
            return first_para
    stem = fallback_filename.rsplit(".", 1)[0].replace("_", " ").replace("-", " ").strip()
    return stem[:200] or "Untitled Document"


def _build_chapters_from_toc(
    doc: ExtractedDocument,
    cleaned_pages: List[CleanedPage],
) -> Optional[List[DetectedChapter]]:
    if not doc.toc:
        return None

    # Prefer top-level TOC entries (minimum level present, typically 1)
    min_level = min(entry[0] for entry in doc.toc)
    top_entries = [entry for entry in doc.toc if entry[0] == min_level]
    if len(top_entries) < 2:
        top_entries = doc.toc[:40]

    # Deduplicate entries pointing to the exact same start page
    deduped: List[tuple[str, int]] = []
    seen_pages = set()
    for _, title, page_num in top_entries:
        if page_num not in seen_pages:
            seen_pages.add(page_num)
            deduped.append((title[:250], page_num))

    if len(deduped) < 2:
        return None

    page_map = {p.page_number: p.text for p in cleaned_pages}
    total_pages = doc.total_pages
    chapters: List[DetectedChapter] = []

    # Preserve front matter before first TOC entry if it contains substantive text
    first_toc_page = deduped[0][1]
    if first_toc_page > 1:
        front_texts = [page_map.get(p, "") for p in range(1, first_toc_page) if page_map.get(p, "").strip()]
        front_joined = "\n\n".join(front_texts).strip()
        if len(front_joined) >= 60:
            chapters.append(
                DetectedChapter(
                    chapter_number=1,
                    title="Front Matter",
                    start_page=1,
                    end_page=first_toc_page - 1,
                    extracted_text=front_joined,
                )
            )

    for idx, (title, start_p) in enumerate(deduped):
        end_p = (deduped[idx + 1][1] - 1) if idx + 1 < len(deduped) else total_pages
        end_p = max(start_p, end_p)
        texts = [page_map.get(p, "") for p in range(start_p, end_p + 1) if page_map.get(p, "").strip()]
        joined = "\n\n".join(texts).strip()
        if not joined:
            continue
        chapters.append(
            DetectedChapter(
                chapter_number=len(chapters) + 1,
                title=title,
                start_page=start_p,
                end_page=end_p,
                extracted_text=joined,
            )
        )

    return chapters if chapters else None


def _build_chapters_from_headings(
    doc: ExtractedDocument,
    cleaned_pages: List[CleanedPage],
) -> Optional[List[DetectedChapter]]:
    # Find dominant body font size from PyMuPDF blocks
    font_sizes = [
        b.font_size
        for p in doc.pages
        for b in p.blocks
        if len(b.text) > 40
    ]
    body_size = sorted(font_sizes)[len(font_sizes) // 2] if font_sizes else 11.0

    # Identify pages that start with or clearly contain a chapter-level heading
    markers: List[tuple[int, str, str]] = []  # (page_number, heading_text, mode)
    for page_idx, cpage in enumerate(cleaned_pages):
        if not cpage.text:
            continue
        paras = [p.strip() for p in cpage.text.split("\n\n") if p.strip()]
        if not paras:
            continue

        # Check top 2 paragraphs on the page for chapter headings
        matched_heading = None
        for para in paras[:2]:
            if len(para) <= 100 and (
                CHAPTER_HEADING_RE.match(para)
                or NUMBERED_HEADING_RE.match(para)
            ):
                matched_heading = para
                break

        # Also check font-size prominence on the first block of the page
        if not matched_heading and doc.pages[page_idx].blocks:
            first_block = min(doc.pages[page_idx].blocks, key=lambda b: b.y0)
            first_line = first_block.text.splitlines()[0].strip()
            if (
                3 <= len(first_line) <= 90
                and first_block.font_size >= body_size * 1.28
                and not first_line.endswith(".")
            ):
                matched_heading = first_line

        if matched_heading:
            markers.append((cpage.page_number, matched_heading[:250], "page"))

    if len(markers) < 2:
        return None

    page_map = {p.page_number: p.text for p in cleaned_pages}
    chapters: List[DetectedChapter] = []

    if markers[0][0] > 1:
        front_texts = [page_map.get(p, "") for p in range(1, markers[0][0]) if page_map.get(p, "").strip()]
        front_joined = "\n\n".join(front_texts).strip()
        if len(front_joined) >= 60:
            chapters.append(
                DetectedChapter(
                    chapter_number=1,
                    title="Introduction",
                    start_page=1,
                    end_page=markers[0][0] - 1,
                    extracted_text=front_joined,
                )
            )

    for idx, (start_p, title, _) in enumerate(markers):
        end_p = (markers[idx + 1][0] - 1) if idx + 1 < len(markers) else doc.total_pages
        end_p = max(start_p, end_p)
        texts = [page_map.get(p, "") for p in range(start_p, end_p + 1) if page_map.get(p, "").strip()]
        joined = "\n\n".join(texts).strip()
        if not joined:
            continue
        chapters.append(
            DetectedChapter(
                chapter_number=len(chapters) + 1,
                title=title,
                start_page=start_p,
                end_page=end_p,
                extracted_text=joined,
            )
        )

    return chapters if len(chapters) >= 2 else None


def _build_page_fallback_sections(
    doc: ExtractedDocument,
    cleaned_pages: List[CleanedPage],
) -> List[DetectedChapter]:
    non_empty = [p for p in cleaned_pages if p.text.strip()]
    if not non_empty:
        return []

    total = doc.total_pages
    if total <= 8:
        page_group_size = total
    elif total <= 30:
        page_group_size = 6
    else:
        page_group_size = 10

    page_map = {p.page_number: p.text for p in cleaned_pages}
    chapters: List[DetectedChapter] = []

    start = 1
    while start <= total:
        end = min(start + page_group_size - 1, total)
        texts = [page_map.get(p, "") for p in range(start, end + 1) if page_map.get(p, "").strip()]
        joined = "\n\n".join(texts).strip()
        if joined:
            idx = len(chapters) + 1
            if total <= page_group_size:
                title = f"Full Document (Pages 1-{total})" if total > 1 else "Full Document"
            else:
                title = f"Section {idx} (Pages {start}-{end})"
            chapters.append(
                DetectedChapter(
                    chapter_number=idx,
                    title=title,
                    start_page=start,
                    end_page=end,
                    extracted_text=joined,
                )
            )
        start = end + 1

    return chapters


def detect_document_structure(
    doc: ExtractedDocument,
    cleaned_pages: List[CleanedPage],
    fallback_filename: str,
) -> tuple[str, Optional[str], List[DetectedChapter]]:
    title = doc.title or _infer_title_from_pages(cleaned_pages, fallback_filename)
    author = doc.author

    chapters = _build_chapters_from_toc(doc, cleaned_pages)
    if not chapters:
        chapters = _build_chapters_from_headings(doc, cleaned_pages)
    if not chapters:
        chapters = _build_page_fallback_sections(doc, cleaned_pages)

    # Renumber sequentially to guarantee contiguous 1..N numbering
    for i, ch in enumerate(chapters, start=1):
        ch.chapter_number = i

    return title, author, chapters
