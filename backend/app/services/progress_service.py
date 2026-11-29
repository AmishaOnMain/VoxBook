from datetime import datetime, timezone
from typing import List
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database.models import Book, Chapter, ListeningProgress
from app.database.repository import Repository


def compute_book_progress_percent(book: Book, chapters: List[Chapter]) -> float:
    if book.completion_status == "completed":
        return 100.0
    if not chapters or book.total_duration <= 0:
        return 0.0

    listened = 0.0
    found_current = False
    for ch in chapters:
        if ch.id == book.last_chapter_id:
            found_current = True
            listened += min(max(book.last_position, 0.0), ch.duration or book.last_position)
        elif ch.is_completed:
            listened += ch.duration
        elif not found_current and book.last_chapter_id is not None:
            # If chapter number is before current chapter, count its duration if not already counted
            current_ch = next((c for c in chapters if c.id == book.last_chapter_id), None)
            if current_ch and ch.chapter_number < current_ch.chapter_number:
                listened += ch.duration

    pct = (listened / book.total_duration) * 100.0 if book.total_duration > 0 else 0.0
    return round(min(max(pct, 0.0), 100.0), 1)


def update_user_listening_progress(
    db: Session,
    user_id: int,
    book: Book,
    chapter: Chapter,
    playback_position: float,
    elapsed_delta: float = 0.0,
    chapter_completed: bool | None = None,
    book_completed: bool | None = None,
    playback_speed: float | None = None,
) -> Book:
    now = datetime.now(timezone.utc)
    clamped_pos = max(0.0, playback_position)
    if chapter.duration > 0:
        clamped_pos = min(clamped_pos, chapter.duration)

    progress_row = Repository.get_chapter_progress(db, user_id, book.id, chapter.id)
    if not progress_row:
        progress_row = ListeningProgress(
            user_id=user_id,
            book_id=book.id,
            chapter_id=chapter.id,
            playback_position=clamped_pos,
            total_listened_seconds=max(0.0, elapsed_delta),
            last_updated=now,
        )
        db.add(progress_row)
    else:
        progress_row.playback_position = clamped_pos
        progress_row.total_listened_seconds = (progress_row.total_listened_seconds or 0.0) + max(0.0, elapsed_delta)
        progress_row.last_updated = now

    if chapter_completed is True or (chapter.duration > 0 and clamped_pos >= max(chapter.duration - 2.0, chapter.duration * 0.98)):
        chapter.is_completed = True
    elif chapter_completed is False:
        chapter.is_completed = False

    book.last_chapter_id = chapter.id
    book.last_position = clamped_pos
    book.last_listened_at = now
    if playback_speed is not None:
        book.playback_speed = playback_speed

    chapters = Repository.list_book_chapters(db, user_id, book.id)
    audio_chapters = [c for c in chapters if c.generation_status == "completed"]
    all_completed = bool(audio_chapters) and all(c.is_completed for c in audio_chapters)

    if book_completed is True or all_completed:
        book.completion_status = "completed"
    elif clamped_pos > 0 or elapsed_delta > 0 or book.last_chapter_id is not None:
        book.completion_status = "in_progress"

    db.commit()
    db.refresh(book)
    return book


def get_user_dashboard_stats(db: Session, user_id: int) -> dict:
    books = db.query(Book).filter(Book.user_id == user_id).all()
    total_books = len(books)
    ready_books = sum(1 for b in books if b.status == "ready_to_listen")
    books_completed = sum(1 for b in books if b.completion_status == "completed")
    books_in_progress = sum(1 for b in books if b.completion_status == "in_progress")
    total_chapters = sum(b.total_chapters for b in books)

    total_listening_seconds = (
        db.query(func.coalesce(func.sum(ListeningProgress.total_listened_seconds), 0.0))
        .filter(ListeningProgress.user_id == user_id)
        .scalar()
    ) or 0.0

    return {
        "total_books": total_books,
        "ready_books": ready_books,
        "total_listening_seconds": round(float(total_listening_seconds), 1),
        "books_completed": books_completed,
        "books_in_progress": books_in_progress,
        "total_chapters": total_chapters,
    }


def get_user_continue_listening(db: Session, user_id: int, limit: int = 6) -> List[Book]:
    return (
        db.query(Book)
        .filter(
            Book.user_id == user_id,
            Book.last_listened_at.isnot(None),
            Book.completion_status == "in_progress",
            Book.status == "ready_to_listen",
        )
        .order_by(Book.last_listened_at.desc())
        .limit(limit)
        .all()
    )


def get_user_listening_history(db: Session, user_id: int, limit: int = 50) -> List[Book]:
    return (
        db.query(Book)
        .filter(
            Book.user_id == user_id,
            Book.last_listened_at.isnot(None),
        )
        .order_by(Book.last_listened_at.desc())
        .limit(limit)
        .all()
    )
