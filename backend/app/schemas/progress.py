from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class ProgressUpdateRequest(BaseModel):
    chapter_id: int
    playback_position: float = Field(..., ge=0.0)
    elapsed_delta: float = Field(default=0.0, ge=0.0, le=120.0)
    chapter_completed: Optional[bool] = None
    book_completed: Optional[bool] = None
    playback_speed: Optional[float] = Field(default=None, ge=0.5, le=2.5)


class ChapterProgressResponse(BaseModel):
    chapter_id: int
    playback_position: float
    last_updated: datetime

    model_config = {"from_attributes": True}


class BookProgressResponse(BaseModel):
    book_id: int
    last_chapter_id: Optional[int] = None
    last_position: float
    last_listened_at: Optional[datetime] = None
    completion_status: str
    playback_speed: float
    progress_percent: float
    chapter_positions: List[ChapterProgressResponse] = []


class DashboardStatsResponse(BaseModel):
    total_books: int
    ready_books: int
    total_listening_seconds: float
    books_completed: int
    books_in_progress: int
    total_chapters: int


class ListeningHistoryItemResponse(BaseModel):
    book_id: int
    title: str
    author: Optional[str] = None
    cover_url: str
    last_chapter_id: Optional[int] = None
    last_chapter_title: Optional[str] = None
    last_position: float
    total_duration: float
    progress_percent: float
    completion_status: str
    last_listened_at: datetime
