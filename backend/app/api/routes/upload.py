from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.api.serializers import book_to_response
from app.config import settings
from app.database.connection import get_db
from app.database.models import Book, User
from app.database.repository import Repository
from app.schemas.book import BookResponse
from app.services.auth_service import get_current_user, verify_csrf_if_cookie_auth
from app.services.cover_service import generate_editorial_cover_svg
from app.services.storage_service import save_user_cover, save_user_upload
from app.utils.file_validation import sanitize_display_filename, validate_pdf_bytes


router = APIRouter(prefix="/api", tags=["Upload"])


@router.post(
    "/upload",
    response_model=BookResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(verify_csrf_if_cookie_auth)],
)
async def upload_document(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    original_name = sanitize_display_filename(file.filename or "document.pdf")
    content = await file.read()

    validate_pdf_bytes(content, original_name, settings.max_upload_bytes)

    rel_pdf_path = save_user_upload(current_user.id, content, extension=".pdf")
    user_settings = Repository.get_or_create_user_settings(db, current_user.id)

    initial_title = Path(original_name).stem.replace("_", " ").replace("-", " ").strip() or "Untitled Document"

    book = Book(
        user_id=current_user.id,
        title=initial_title[:300],
        author=None,
        original_filename=original_name,
        file_path=rel_pdf_path,
        file_size=len(content),
        status="uploaded",
        narration_mode=user_settings.default_narration_mode,
        selected_voice=user_settings.default_voice,
        playback_speed=user_settings.default_playback_speed,
    )
    db.add(book)
    db.flush()

    svg = generate_editorial_cover_svg(book.title, book.author, seed=f"{current_user.id}-{book.id}")
    book.cover_path = save_user_cover(current_user.id, svg, book.id)

    db.commit()
    db.refresh(book)
    return book_to_response(db, book)
