from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.config import settings
from app.database.connection import get_db
from app.database.models import Book, User
from app.database.repository import Repository
from app.schemas.settings import StorageInfoResponse, UserSettingsResponse, UserSettingsUpdateRequest
from app.services.auth_service import get_current_user, verify_csrf_if_cookie_auth
from app.services.storage_service import delete_user_storage, get_user_storage_stats


router = APIRouter(prefix="/api/settings", tags=["Settings"])


@router.get("", response_model=UserSettingsResponse)
def get_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = Repository.get_or_create_user_settings(db, current_user.id)
    return UserSettingsResponse.model_validate(row)


@router.put(
    "",
    response_model=UserSettingsResponse,
    dependencies=[Depends(verify_csrf_if_cookie_auth)],
)
def update_settings(
    payload: UserSettingsUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = Repository.get_or_create_user_settings(db, current_user.id)

    if payload.default_narration_mode is not None:
        row.default_narration_mode = payload.default_narration_mode
    if payload.default_voice is not None:
        row.default_voice = payload.default_voice
    if payload.default_playback_speed is not None:
        row.default_playback_speed = payload.default_playback_speed
    if payload.preferred_language is not None:
        row.preferred_language = payload.preferred_language

    db.commit()
    db.refresh(row)
    return UserSettingsResponse.model_validate(row)


@router.get("/storage", response_model=StorageInfoResponse)
def get_storage_info(
    current_user: User = Depends(get_current_user),
):
    stats = get_user_storage_stats(current_user.id)
    return StorageInfoResponse(
        **stats,
        max_upload_size_mb=settings.MAX_UPLOAD_SIZE_MB,
    )


@router.delete("/library", dependencies=[Depends(verify_csrf_if_cookie_auth)])
def delete_all_user_library(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    books = db.query(Book).filter(Book.user_id == current_user.id).all()
    count = len(books)
    for b in books:
        db.delete(b)
    db.commit()
    delete_user_storage(current_user.id)
    return {"message": f"Deleted {count} book(s) and cleared your personal audio storage."}
