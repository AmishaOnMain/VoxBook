from sqlalchemy.orm import Session

from app.database.models import Book, Chapter, GenerationJob
from app.database.repository import Repository
from app.schemas.audio import GenerationJobResponse
from app.schemas.book import BookDetailResponse, BookResponse
from app.schemas.chapter import ChapterDetailResponse, ChapterSummaryResponse
from app.services.progress_service import compute_book_progress_percent


def chapter_to_summary(ch: Chapter) -> ChapterSummaryResponse:
    words = len((ch.extracted_text or "").split())
    return ChapterSummaryResponse(
        id=ch.id,
        book_id=ch.book_id,
        title=ch.title,
        chapter_number=ch.chapter_number,
        start_page=ch.start_page,
        end_page=ch.end_page,
        duration=ch.duration,
        generation_status=ch.generation_status,
        is_completed=ch.is_completed,
        has_audio=bool(ch.audio_path and ch.generation_status == "completed"),
        has_narration_text=bool(ch.narration_text and ch.narration_text.strip()),
        word_count=words,
    )


def chapter_to_detail(ch: Chapter) -> ChapterDetailResponse:
    summary = chapter_to_summary(ch)
    return ChapterDetailResponse(
        **summary.model_dump(),
        extracted_text=ch.extracted_text,
        narration_text=ch.narration_text,
    )


def book_to_response(db: Session, book: Book) -> BookResponse:
    chapters = Repository.list_book_chapters(db, book.user_id, book.id)
    pct = compute_book_progress_percent(book, chapters)
    last_ch_title = None
    if book.last_chapter_id:
        match = next((c for c in chapters if c.id == book.last_chapter_id), None)
        if match:
            last_ch_title = match.title
    return BookResponse(
        id=book.id,
        title=book.title,
        author=book.author,
        original_filename=book.original_filename,
        file_size=book.file_size,
        upload_date=book.upload_date,
        status=book.status,
        status_message=book.status_message,
        total_pages=book.total_pages,
        total_chapters=book.total_chapters,
        total_duration=book.total_duration,
        narration_mode=book.narration_mode,
        selected_voice=book.selected_voice,
        playback_speed=book.playback_speed,
        last_position=book.last_position,
        last_chapter_id=book.last_chapter_id,
        last_listened_at=book.last_listened_at,
        completion_status=book.completion_status,
        cover_url=f"/api/books/{book.id}/cover",
        progress_percent=pct,
        last_chapter_title=last_ch_title,
    )


def book_to_detail(db: Session, book: Book) -> BookDetailResponse:
    base = book_to_response(db, book)
    chapters = Repository.list_book_chapters(db, book.user_id, book.id)
    latest_job = Repository.get_latest_book_job(db, book.user_id, book.id)
    return BookDetailResponse(
        **base.model_dump(),
        chapters=[chapter_to_summary(ch) for ch in chapters],
        latest_job_id=latest_job.id if latest_job else None,
        latest_job_status=latest_job.status if latest_job else None,
    )


def job_to_response(job: GenerationJob) -> GenerationJobResponse:
    pct = 0.0
    if job.status == "completed":
        pct = 100.0
    elif job.total_steps > 0:
        pct = round(min(100.0, (job.completed_steps / job.total_steps) * 100.0), 1)
    return GenerationJobResponse(
        id=job.id,
        book_id=job.book_id,
        job_type=job.job_type,
        status=job.status,
        current_step=job.current_step,
        total_steps=job.total_steps,
        completed_steps=job.completed_steps,
        percentage=pct,
        error_message=job.error_message,
        created_at=job.created_at,
        updated_at=job.updated_at,
    )
