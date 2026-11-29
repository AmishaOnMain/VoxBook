from typing import Optional
from pydantic import BaseModel, Field


class ChapterSummaryResponse(BaseModel):
    id: int
    book_id: int
    title: str
    chapter_number: int
    start_page: int
    end_page: int
    duration: float
    generation_status: str
    is_completed: bool
    has_audio: bool = False
    has_narration_text: bool = False
    word_count: int = 0

    model_config = {"from_attributes": True}


class ChapterDetailResponse(ChapterSummaryResponse):
    extracted_text: str
    narration_text: Optional[str] = None


class ChapterUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=300)
    narration_text: Optional[str] = None
