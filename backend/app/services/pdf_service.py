from dataclasses import dataclass, field
from pathlib import Path
from typing import List, Optional, Tuple
import pymupdf as fitz  # PyMuPDF


class PDFExtractionError(Exception):
    """Raised when a PDF cannot be read or contains no extractable text."""


@dataclass
class ExtractedBlock:
    text: str
    font_size: float
    is_bold: bool
    y0: float


@dataclass
class ExtractedPage:
    page_number: int
    raw_text: str
    blocks: List[ExtractedBlock] = field(default_factory=list)
    image_count: int = 0


@dataclass
class ExtractedDocument:
    title: Optional[str]
    author: Optional[str]
    total_pages: int
    toc: List[Tuple[int, str, int]]
    pages: List[ExtractedPage]


def extract_pdf_document(pdf_path: Path) -> ExtractedDocument:
    if not pdf_path.exists():
        raise PDFExtractionError("Uploaded PDF file could not be found on disk.")

    try:
        doc = fitz.open(str(pdf_path))
    except fitz.FileDataError as exc:
        raise PDFExtractionError("The PDF file appears to be corrupted or malformed.") from exc
    except Exception as exc:
        raise PDFExtractionError(f"Unable to open PDF document: {exc}") from exc

    try:
        if doc.needs_pass:
            raise PDFExtractionError(
                "This PDF is password-protected. Please unlock the file and upload it again."
            )

        if doc.page_count == 0:
            raise PDFExtractionError("This PDF contains zero pages.")

        metadata = doc.metadata or {}
        raw_title = (metadata.get("title") or "").strip() or None
        raw_author = (metadata.get("author") or "").strip() or None

        # Discard generic PDF producer titles
        if raw_title and raw_title.lower() in {"untitled", "microsoft word", "document", "presentation"}:
            raw_title = None

        toc_raw = doc.get_toc(simple=True) or []
        toc: List[Tuple[int, str, int]] = []
        for entry in toc_raw:
            if len(entry) >= 3:
                level, heading, page_num = int(entry[0]), str(entry[1]).strip(), int(entry[2])
                if heading and 1 <= page_num <= doc.page_count:
                    toc.append((level, heading, page_num))

        pages: List[ExtractedPage] = []
        total_non_ws_chars = 0
        total_images = 0

        for idx in range(doc.page_count):
            page = doc[idx]
            page_num = idx + 1
            raw_text = page.get_text("text") or ""
            total_non_ws_chars += len("".join(raw_text.split()))
            images = page.get_images(full=False) or []
            total_images += len(images)

            extracted_blocks: List[ExtractedBlock] = []
            try:
                page_dict = page.get_text("dict")
                for block in page_dict.get("blocks", []):
                    if block.get("type") != 0:
                        continue
                    lines_text: List[str] = []
                    sizes: List[float] = []
                    bold_flags = 0
                    span_count = 0
                    for line in block.get("lines", []):
                        line_chars = []
                        for span in line.get("spans", []):
                            stext = span.get("text", "")
                            if stext.strip():
                                sizes.append(float(span.get("size", 11.0)))
                                if int(span.get("flags", 0)) & 16:  # bold bit
                                    bold_flags += 1
                                span_count += 1
                            line_chars.append(stext)
                        joined = "".join(line_chars).strip()
                        if joined:
                            lines_text.append(joined)
                    block_text = "\n".join(lines_text).strip()
                    if block_text:
                        avg_size = sum(sizes) / len(sizes) if sizes else 11.0
                        is_bold = span_count > 0 and (bold_flags / span_count) >= 0.6
                        bbox = block.get("bbox", (0, 0, 0, 0))
                        extracted_blocks.append(
                            ExtractedBlock(
                                text=block_text,
                                font_size=avg_size,
                                is_bold=is_bold,
                                y0=float(bbox[1]),
                            )
                        )
            except Exception:
                pass

            pages.append(
                ExtractedPage(
                    page_number=page_num,
                    raw_text=raw_text,
                    blocks=extracted_blocks,
                    image_count=len(images),
                )
            )

        # Detect scanned / image-only PDF
        avg_chars_per_page = total_non_ws_chars / max(doc.page_count, 1)
        if total_non_ws_chars < 30 or (avg_chars_per_page < 15 and total_images > 0):
            raise PDFExtractionError(
                "This document appears to be scanned or image-based with little or no extractable text. "
                "Optical character recognition (OCR) is not available for scanned PDFs."
            )

        return ExtractedDocument(
            title=raw_title,
            author=raw_author,
            total_pages=doc.page_count,
            toc=toc,
            pages=pages,
        )
    finally:
        doc.close()
