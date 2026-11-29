from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class PrepareNarrationRequest(BaseModel):
    mode: str = Field(default="faithful", pattern="^(faithful|study)$")
    use_optional_enhancer: bool = False


class NarrationPreviewChapter(BaseModel):
    chapter_id: int
    chapter_number: int
    title: str
    extracted_text: str
    narration_text: str


class NarrationPreviewResponse(BaseModel):
    book_id: int
    mode: str
    chapters: List[NarrationPreviewChapter]


class GenerateAudioRequest(BaseModel):
    narration_mode: Optional[str] = Field(default=None, pattern="^(faithful|study)$")
    voice: Optional[str] = Field(default=None, min_length=2, max_length=100)
    language: Optional[str] = Field(default=None, min_length=2, max_length=30)
    speed: Optional[float] = Field(default=None, ge=0.75, le=2.0)


class GenerationJobResponse(BaseModel):
    id: int
    book_id: int
    job_type: str
    status: str
    current_step: Optional[str] = None
    total_steps: int
    completed_steps: int
    percentage: float = 0.0
    error_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class VoiceOptionResponse(BaseModel):
    short_name: str
    friendly_name: str
    locale: str
    gender: str
