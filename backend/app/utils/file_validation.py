from pathlib import Path
import re
from fastapi import HTTPException, status


PDF_MAGIC = b"%PDF-"


def sanitize_display_filename(filename: str) -> str:
    base = Path(filename or "document.pdf").name
    cleaned = re.sub(r"[^\w\-. ()]+", "_", base).strip()
    return cleaned[:240] or "document.pdf"


def validate_pdf_bytes(content: bytes, filename: str, max_bytes: int) -> None:
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(content) > max_bytes:
        max_mb = max_bytes // (1024 * 1024)
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds the maximum allowed size of {max_mb} MB.",
        )

    ext = Path(filename or "").suffix.lower()
    if ext != ".pdf":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF documents (.pdf) are supported.",
        )

    # Check PDF signature in the first 1024 bytes (some valid PDFs have a BOM or leading whitespace)
    header_window = content[:1024]
    if PDF_MAGIC not in header_window:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The uploaded file does not appear to be a valid PDF document.",
        )
