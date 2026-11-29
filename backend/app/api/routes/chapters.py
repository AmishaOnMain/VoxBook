from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.serializers import chapter_to_detail, chapter_to_summary
from app.database.connection import get_db
from app.database.models import User
from app.database.repository import Repository
from app.schemas.chapter import ChapterDetailResponse, ChapterSummaryResponse, ChapterUpdateRequest
from app.services.auth_service import get_current_user, verify_csrf_if_cookie_auth


router = APIRouter(prefix="/api/books/{book_id}/chapters", tags=["Chapters"])


@router.get("", response_model=List[ChapterSummaryResponse])
def list_chapters(
    book_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = Repository.get_user_book(db, current_user.id, book_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    chapters = Repository.list_book_chapters(db, current_user.id, book_id)
    return [chapter_to_summary(ch) for ch in chapters]


@router.get("/{chapter_id}", response_model=ChapterDetailResponse)
def get_chapter(
    book_id: int,
    chapter_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    chapter = Repository.get_user_chapter(db, current_user.id, book_id, chapter_id)
    if not chapter:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")
    return chapter_to_detail(chapter)


@router.patch(
    "/{chapter_id}",
    response_model=ChapterDetailResponse,
    dependencies=[Depends(verify_csrf_if_cookie_auth)],
)
def update_chapter(
    book_id: int,
    chapter_id: int,
    payload: ChapterUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    chapter = Repository.get_user_chapter(db, current_user.id, book_id, chapter_id)
    if not chapter:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")

    if payload.title is not None:
        cleaned = payload.title.strip()
        if not cleaned:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Chapter title cannot be empty.")
        chapter.title = cleaned

    if payload.narration_text is not None:
        chapter.narration_text = payload.narration_text.strip()

    db.commit()
    db.refresh(chapter)
    return chapter_to_detail(chapter)
