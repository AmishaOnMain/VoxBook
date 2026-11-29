from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.serializers import book_to_response
from app.database.connection import get_db
from app.database.models import User
from app.database.repository import Repository
from app.schemas.book import BookResponse
from app.schemas.progress import DashboardStatsResponse, ListeningHistoryItemResponse
from app.services.auth_service import get_current_user
from app.services.progress_service import (
    compute_book_progress_percent,
    get_user_continue_listening,
    get_user_dashboard_stats,
    get_user_listening_history,
)


router = APIRouter(prefix="/api/dashboard", tags=["Dashboard & History"])


@router.get("/stats", response_model=DashboardStatsResponse)
def dashboard_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stats = get_user_dashboard_stats(db, current_user.id)
    return DashboardStatsResponse(**stats)


@router.get("/continue-listening", response_model=List[BookResponse])
def continue_listening(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    books = get_user_continue_listening(db, current_user.id)
    return [book_to_response(db, b) for b in books]


@router.get("/recently-added", response_model=List[BookResponse])
def recently_added(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    books = Repository.list_user_books(db, current_user.id, sort="recent")[:8]
    return [book_to_response(db, b) for b in books]


@router.get("/history", response_model=List[ListeningHistoryItemResponse])
def listening_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    books = get_user_listening_history(db, current_user.id)
    items: List[ListeningHistoryItemResponse] = []
    for book in books:
        chapters = Repository.list_book_chapters(db, current_user.id, book.id)
        last_ch = next((c for c in chapters if c.id == book.last_chapter_id), None)
        pct = compute_book_progress_percent(book, chapters)
        items.append(
            ListeningHistoryItemResponse(
                book_id=book.id,
                title=book.title,
                author=book.author,
                cover_url=f"/api/books/{book.id}/cover",
                last_chapter_id=book.last_chapter_id,
                last_chapter_title=last_ch.title if last_ch else None,
                last_position=book.last_position,
                total_duration=book.total_duration,
                progress_percent=pct,
                completion_status=book.completion_status,
                last_listened_at=book.last_listened_at,
            )
        )
    return items
