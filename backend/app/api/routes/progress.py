from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.database.models import User
from app.database.repository import Repository
from app.schemas.progress import BookProgressResponse, ChapterProgressResponse, ProgressUpdateRequest
from app.services.auth_service import get_current_user, verify_csrf_if_cookie_auth
from app.services.progress_service import compute_book_progress_percent, update_user_listening_progress


router = APIRouter(prefix="/api/books/{book_id}/progress", tags=["Listening Progress"])


@router.get("", response_model=BookProgressResponse)
def get_book_progress(
    book_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = Repository.get_user_book(db, current_user.id, book_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    chapters = Repository.list_book_chapters(db, current_user.id, book.id)
    positions = Repository.list_book_chapter_progress(db, current_user.id, book.id)
    pct = compute_book_progress_percent(book, chapters)

    return BookProgressResponse(
        book_id=book.id,
        last_chapter_id=book.last_chapter_id,
        last_position=book.last_position,
        last_listened_at=book.last_listened_at,
        completion_status=book.completion_status,
        playback_speed=book.playback_speed,
        progress_percent=pct,
        chapter_positions=[ChapterProgressResponse.model_validate(p) for p in positions],
    )


@router.put(
    "",
    response_model=BookProgressResponse,
    dependencies=[Depends(verify_csrf_if_cookie_auth)],
)
def put_book_progress(
    book_id: int,
    payload: ProgressUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = Repository.get_user_book(db, current_user.id, book_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    chapter = Repository.get_user_chapter(db, current_user.id, book.id, payload.chapter_id)
    if not chapter:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")

    updated_book = update_user_listening_progress(
        db=db,
        user_id=current_user.id,
        book=book,
        chapter=chapter,
        playback_position=payload.playback_position,
        elapsed_delta=payload.elapsed_delta,
        chapter_completed=payload.chapter_completed,
        book_completed=payload.book_completed,
        playback_speed=payload.playback_speed,
    )

    chapters = Repository.list_book_chapters(db, current_user.id, updated_book.id)
    positions = Repository.list_book_chapter_progress(db, current_user.id, updated_book.id)
    pct = compute_book_progress_percent(updated_book, chapters)

    return BookProgressResponse(
        book_id=updated_book.id,
        last_chapter_id=updated_book.last_chapter_id,
        last_position=updated_book.last_position,
        last_listened_at=updated_book.last_listened_at,
        completion_status=updated_book.completion_status,
        playback_speed=updated_book.playback_speed,
        progress_percent=pct,
        chapter_positions=[ChapterProgressResponse.model_validate(p) for p in positions],
    )
