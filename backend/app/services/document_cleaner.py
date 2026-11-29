from collections import Counter
from dataclasses import dataclass
import re
from typing import List, Set

from app.services.pdf_service import ExtractedPage


PAGE_NUMBER_LINE_RE = re.compile(
    r"^\s*(?:page\s+)?(?:\d{1,5}|[ivxlcdm]{1,7})(?:\s+of\s+\d{1,5})?\s*$",
    re.IGNORECASE,
)
CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
HYPHEN_BREAK_RE = re.compile(r"([A-Za-z]{2,})-\s*\n\s*([a-z]{2,})")
MULTI_SPACE_RE = re.compile(r"[ \t]{2,}")


@dataclass
class CleanedPage:
    page_number: int
    text: str


def _normalize_for_repeat_check(line: str) -> str:
    # Replace digits with '#' so "Chapter 1 | 12" and "Chapter 1 | 13" match as repeated headers
    s = re.sub(r"\d+", "#", line.strip())
    return re.sub(r"\s+", " ", s).lower()


def _detect_repeated_margin_lines(pages: List[ExtractedPage]) -> tuple[Set[str], Set[str]]:
    if len(pages) < 3:
        return set(), set()

    top_counter: Counter[str] = Counter()
    bottom_counter: Counter[str] = Counter()

    for page in pages:
        lines = [ln.strip() for ln in page.raw_text.splitlines() if ln.strip()]
        if not lines:
            continue
        for ln in lines[:2]:
            if len(ln) <= 100:
                top_counter[_normalize_for_repeat_check(ln)] += 1
        for ln in lines[-2:]:
            if len(ln) <= 100:
                bottom_counter[_normalize_for_repeat_check(ln)] += 1

    threshold = max(3, int(len(pages) * 0.4))
    repeated_top = {k for k, v in top_counter.items() if v >= threshold and len(k) > 1}
    repeated_bottom = {k for k, v in bottom_counter.items() if v >= threshold and len(k) > 1}
    return repeated_top, repeated_bottom


def _clean_single_page_lines(
    raw_text: str,
    repeated_top: Set[str],
    repeated_bottom: Set[str],
) -> str:
    text = raw_text.replace("\r\n", "\n").replace("\r", "\n").replace("\u00a0", " ")
    text = CONTROL_CHARS_RE.sub("", text)

    lines = text.splitlines()
    # Strip trailing empty lines
    while lines and not lines[0].strip():
        lines.pop(0)
    while lines and not lines[-1].strip():
        lines.pop()

    if not lines:
        return ""

    # Remove top repeated header or standalone page number
    for _ in range(2):
        if not lines:
            break
        first = lines[0].strip()
        norm = _normalize_for_repeat_check(first)
        if norm in repeated_top or PAGE_NUMBER_LINE_RE.match(first):
            lines.pop(0)
            while lines and not lines[0].strip():
                lines.pop(0)
        else:
            break

    # Remove bottom repeated footer or standalone page number
    for _ in range(2):
        if not lines:
            break
        last = lines[-1].strip()
        norm = _normalize_for_repeat_check(last)
        if norm in repeated_bottom or PAGE_NUMBER_LINE_RE.match(last):
            lines.pop()
            while lines and not lines[-1].strip():
                lines.pop()
        else:
            break

    joined = "\n".join(lines)
    # Rejoin hyphenated words split across line breaks
    joined = HYPHEN_BREAK_RE.sub(r"\1\2", joined)

    # Reconstruct paragraphs carefully without merging headings/list items/separate paragraphs
    out_paragraphs: List[str] = []
    raw_paragraphs = re.split(r"\n\s*\n", joined)

    for raw_para in raw_paragraphs:
        para_lines = [MULTI_SPACE_RE.sub(" ", ln.strip()) for ln in raw_para.splitlines() if ln.strip()]
        if not para_lines:
            continue

        buf: List[str] = []
        for idx, line in enumerate(para_lines):
            if not buf:
                buf.append(line)
                continue

            prev = buf[-1]
            is_bullet = bool(re.match(r"^(?:[-*•]|\d+[.)]|[a-zA-Z][.)])\s+", line))
            prev_ends_sentence = bool(re.search(r"[.!?\"'”’)\]]$", prev))
            prev_is_short_heading = len(prev) < 60 and not prev_ends_sentence and line[0].isupper() and len(prev.split()) <= 8

            if is_bullet or (prev_ends_sentence and len(prev) < 55 and line[0].isupper()) or prev_is_short_heading:
                out_paragraphs.append(" ".join(buf))
                buf = [line]
            else:
                buf.append(line)

        if buf:
            out_paragraphs.append(" ".join(buf))

    return "\n\n".join(out_paragraphs).strip()


def clean_extracted_pages(pages: List[ExtractedPage]) -> List[CleanedPage]:
    repeated_top, repeated_bottom = _detect_repeated_margin_lines(pages)
    cleaned: List[CleanedPage] = []
    for page in pages:
        cleaned_text = _clean_single_page_lines(page.raw_text, repeated_top, repeated_bottom)
        cleaned.append(CleanedPage(page_number=page.page_number, text=cleaned_text))
    return cleaned
