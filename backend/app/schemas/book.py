from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field

from app.schemas.chapter import ChapterSummaryResponse


class BookUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=300)
    author: Optional[str] = Field(default=None, max_length=200)
    narration_mode: Optional[str] = Field(default=None, pattern="^(faithful|study)$")
    selected_voice: Optional[str] = Field(default=None, min_length=2, max_length=100)
    playback_speed: Optional[float] = Field(default=None, ge=0.5, le=2.5)


class BookResponse(BaseModel):
    id: int
    title: str
    author: Optional[str] = None
    original_filename: str
    file_size: int
    upload_date: datetime
    status: str
    status_message: Optional[str] = None
    total_pages: int
    total_chapters: int
    total_duration: float
    narration_mode: str
    selected_voice: str
    playback_speed: float
    last_position: float
    last_chapter_id: Optional[int] = None
    last_listened_at: Optional[datetime] = None
    completion_status: str
    cover_url: str
    progress_percent: float = 0.0
    last_chapter_title: Optional[str] = None

    model_config = {"from_attributes": True}


class BookDetailResponse(BookResponse):
    chapters: List[ChapterSummaryResponse] = []
    latest_job_id: Optional[int] = None
    latest_job_status: Optional[str] = None


class BookListResponse(BaseModel):
    items: List[BookResponse]
    total: int
