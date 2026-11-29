from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class UserSettingsResponse(BaseModel):
    default_narration_mode: str
    default_voice: str
    default_playback_speed: float
    preferred_language: str
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class UserSettingsUpdateRequest(BaseModel):
    default_narration_mode: Optional[str] = Field(default=None, pattern="^(faithful|study)$")
    default_voice: Optional[str] = Field(default=None, min_length=2, max_length=100)
    default_playback_speed: Optional[float] = Field(default=None, ge=0.75, le=2.0)
    preferred_language: Optional[str] = Field(default=None, min_length=2, max_length=30)


class StorageInfoResponse(BaseModel):
    total_bytes: int
    uploads_bytes: int
    audio_bytes: int
    covers_bytes: int
    file_count: int
    max_upload_size_mb: int
