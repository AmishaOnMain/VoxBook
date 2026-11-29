import asyncio
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.api.serializers import book_to_detail, book_to_response
from app.database.connection import get_db
from app.database.models import Chapter, User
from app.database.repository import Repository
from app.schemas.book import BookDetailResponse, BookListResponse, BookResponse, BookUpdateRequest
from app.services.auth_service import get_current_user, verify_csrf_if_cookie_auth
from app.services.chapter_detector import detect_document_structure
from app.services.cover_service import generate_editorial_cover_svg
from app.services.document_cleaner import clean_extracted_pages
from app.services.pdf_service import PDFExtractionError, extract_pdf_document
from app.services.storage_service import (
    delete_book_audio_dir,
    delete_stored_file,
    resolve_user_file,
    save_user_cover,
)


router = APIRouter(prefix="/api/books", tags=["Books"])


def _get_owned_book_or_404(db: Session, user_id: int, book_id: int):
    book = Repository.get_user_book(db, user_id, book_id)
    if not book:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Book not found.",
        )
    return book


@router.get("", response_model=BookListResponse)
def list_books(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    sort: str = Query(default="recent", pattern="^(recent|oldest|title_asc|title_desc)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    books = Repository.list_user_books(
        db=db,
        user_id=current_user.id,
        search=search,
        status_filter=status_filter,
        sort=sort,
    )
    items = [book_to_response(db, b) for b in books]
    return BookListResponse(items=items, total=len(items))


@router.get("/{book_id}", response_model=BookDetailResponse)
def get_book(
    book_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = _get_owned_book_or_404(db, current_user.id, book_id)
    return book_to_detail(db, book)


@router.patch("/{book_id}", response_model=BookDetailResponse, dependencies=[Depends(verify_csrf_if_cookie_auth)])
@router.put("/{book_id}", response_model=BookDetailResponse, dependencies=[Depends(verify_csrf_if_cookie_auth)])
def update_book(
    book_id: int,
    payload: BookUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = _get_owned_book_or_404(db, current_user.id, book_id)
    cover_dirty = False

    if payload.title is not None:
        cleaned_title = payload.title.strip()
        if not cleaned_title:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Title cannot be empty.")
        book.title = cleaned_title
        cover_dirty = True

    if payload.author is not None:
        book.author = payload.author.strip() or None
        cover_dirty = True

    if payload.narration_mode is not None:
        book.narration_mode = payload.narration_mode

    if payload.selected_voice is not None:
        book.selected_voice = payload.selected_voice

    if payload.playback_speed is not None:
        book.playback_speed = payload.playback_speed

    if cover_dirty:
        old_cover = book.cover_path
        svg = generate_editorial_cover_svg(book.title, book.author, seed=f"{current_user.id}-{book.id}")
        book.cover_path = save_user_cover(current_user.id, svg, book.id)
        delete_stored_file(current_user.id, old_cover)

    db.commit()
    db.refresh(book)
    return book_to_detail(db, book)


@router.delete("/{book_id}", dependencies=[Depends(verify_csrf_if_cookie_auth)])
def delete_book(
    book_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = _get_owned_book_or_404(db, current_user.id, book_id)
    file_path = book.file_path
    cover_path = book.cover_path

    db.delete(book)
    db.commit()

    delete_stored_file(current_user.id, file_path)
    delete_stored_file(current_user.id, cover_path)
    delete_book_audio_dir(current_user.id, book_id)

    return {"message": "Book and associated files deleted successfully."}


@router.get("/{book_id}/cover")
def get_book_cover(
    book_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = _get_owned_book_or_404(db, current_user.id, book_id)
    if book.cover_path:
        try:
            cover_file = resolve_user_file(current_user.id, book.cover_path)
            if cover_file.exists():
                return Response(
                    content=cover_file.read_text(encoding="utf-8"),
                    media_type="image/svg+xml",
                    headers={"Cache-Control": "private, max-age=300"},
                )
        except Exception:
            pass

    svg = generate_editorial_cover_svg(book.title, book.author, seed=f"{current_user.id}-{book.id}")
    return Response(content=svg, media_type="image/svg+xml")


@router.post(
    "/{book_id}/process",
    response_model=BookDetailResponse,
    dependencies=[Depends(verify_csrf_if_cookie_auth)],
)
async def process_book(
    book_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = _get_owned_book_or_404(db, current_user.id, book_id)
    if book.status == "generating_audio":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Audio generation is currently in progress for this book.",
        )

    try:
        pdf_path = resolve_user_file(current_user.id, book.file_path)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    book.status = "extracting"
    book.status_message = None
    db.commit()

    try:
        extracted = await asyncio.to_thread(extract_pdf_document, pdf_path)
        cleaned_pages = await asyncio.to_thread(clean_extracted_pages, extracted.pages)
        detected_title, detected_author, detected_chapters = await asyncio.to_thread(
            detect_document_structure,
            extracted,
            cleaned_pages,
            book.original_filename,
        )
        if not detected_chapters:
            raise PDFExtractionError(
                "No readable text sections could be extracted from this PDF."
            )
    except PDFExtractionError as exc:
        book.status = "failed"
        book.status_message = str(exc)
        db.commit()
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    except Exception as exc:
        book.status = "failed"
        book.status_message = f"Document processing failed: {exc}"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred while processing the PDF.",
        ) from exc

    # Clear previous chapters & audio if re-processing
    db.query(Chapter).filter(Chapter.book_id == book.id).delete()
    delete_book_audio_dir(current_user.id, book.id)

    for ch in detected_chapters:
        db.add(
            Chapter(
                book_id=book.id,
                title=ch.title,
                chapter_number=ch.chapter_number,
                start_page=ch.start_page,
                end_page=ch.end_page,
                extracted_text=ch.extracted_text,
                narration_text=None,
                generation_status="pending",
            )
        )

    book.title = detected_title[:300]
    if detected_author:
        book.author = detected_author[:200]
    book.total_pages = extracted.total_pages
    book.total_chapters = len(detected_chapters)
    book.total_duration = 0.0
    book.last_chapter_id = None
    book.last_position = 0.0
    book.completion_status = "not_started"
    book.status = "ready_to_review"
    book.status_message = None

    old_cover = book.cover_path
    svg = generate_editorial_cover_svg(book.title, book.author, seed=f"{current_user.id}-{book.id}")
    book.cover_path = save_user_cover(current_user.id, svg, book.id)
    delete_stored_file(current_user.id, old_cover)

    db.commit()
    db.refresh(book)
    return book_to_detail(db, book)


@router.get("/{book_id}/processing-status")
def get_processing_status(
    book_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = _get_owned_book_or_404(db, current_user.id, book_id)
    latest_job = Repository.get_latest_book_job(db, current_user.id, book.id)
    return {
        "book_id": book.id,
        "status": book.status,
        "status_message": book.status_message,
        "total_pages": book.total_pages,
        "total_chapters": book.total_chapters,
        "latest_job": {
            "id": latest_job.id,
            "status": latest_job.status,
            "current_step": latest_job.current_step,
            "total_steps": latest_job.total_steps,
            "completed_steps": latest_job.completed_steps,
            "error_message": latest_job.error_message,
        }
        if latest_job
        else None,
    }
