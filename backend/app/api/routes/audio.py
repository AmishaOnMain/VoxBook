from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.serializers import job_to_response
from app.database.connection import get_db
from app.database.models import GenerationJob, User
from app.database.repository import Repository
from app.schemas.audio import (
    GenerateAudioRequest,
    GenerationJobResponse,
    NarrationPreviewChapter,
    NarrationPreviewResponse,
    PrepareNarrationRequest,
    VoiceOptionResponse,
)
from app.services.audio_service import build_audio_stream_response
from app.services.auth_service import get_current_user, verify_csrf_if_cookie_auth
from app.services.narration_service import NarrationPreparationError, prepare_chapter_narration
from app.services.storage_service import delete_book_audio_dir, resolve_user_file
from app.services.tts_service import TTSServiceError, get_tts_provider
from app.workers.audio_worker import enqueue_audio_generation_job


router = APIRouter(prefix="/api", tags=["Audio & Narration"])


@router.get("/audio/voices", response_model=List[VoiceOptionResponse])
async def list_voices(
    locale: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
):
    tts = get_tts_provider()
    try:
        voices = await tts.list_voices()
    except TTSServiceError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc

    if locale:
        prefix = locale.strip().lower()
        voices = [v for v in voices if v["locale"].lower().startswith(prefix)]
    return [VoiceOptionResponse(**v) for v in voices]


@router.post(
    "/books/{book_id}/prepare-narration",
    response_model=NarrationPreviewResponse,
    dependencies=[Depends(verify_csrf_if_cookie_auth)],
)
async def prepare_narration(
    book_id: int,
    payload: PrepareNarrationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = Repository.get_user_book(db, current_user.id, book_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    chapters = Repository.list_book_chapters(db, current_user.id, book.id)
    if not chapters:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Document text has not been extracted yet. Process the PDF first.",
        )

    book.narration_mode = payload.mode
    preview_chapters: List[NarrationPreviewChapter] = []

    try:
        for ch in chapters:
            prepared = await prepare_chapter_narration(
                extracted_text=ch.extracted_text,
                mode=payload.mode,
                chapter_title=ch.title,
                use_optional_enhancer=payload.use_optional_enhancer,
            )
            ch.narration_text = prepared
            preview_chapters.append(
                NarrationPreviewChapter(
                    chapter_id=ch.id,
                    chapter_number=ch.chapter_number,
                    title=ch.title,
                    extracted_text=ch.extracted_text,
                    narration_text=prepared,
                )
            )
    except NarrationPreparationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc

    db.commit()
    return NarrationPreviewResponse(
        book_id=book.id,
        mode=book.narration_mode,
        chapters=preview_chapters,
    )


@router.get("/books/{book_id}/narration-preview", response_model=NarrationPreviewResponse)
async def get_narration_preview(
    book_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = Repository.get_user_book(db, current_user.id, book_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    chapters = Repository.list_book_chapters(db, current_user.id, book.id)
    if not chapters:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No chapters found for this book.",
        )

    preview_chapters: List[NarrationPreviewChapter] = []
    updated = False
    for ch in chapters:
        if not ch.narration_text:
            ch.narration_text = await prepare_chapter_narration(
                extracted_text=ch.extracted_text,
                mode=book.narration_mode,
                chapter_title=ch.title,
                use_optional_enhancer=False,
            )
            updated = True
        preview_chapters.append(
            NarrationPreviewChapter(
                chapter_id=ch.id,
                chapter_number=ch.chapter_number,
                title=ch.title,
                extracted_text=ch.extracted_text,
                narration_text=ch.narration_text,
            )
        )

    if updated:
        db.commit()

    return NarrationPreviewResponse(
        book_id=book.id,
        mode=book.narration_mode,
        chapters=preview_chapters,
    )


@router.post(
    "/books/{book_id}/generate-audio",
    response_model=GenerationJobResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(verify_csrf_if_cookie_auth)],
)
async def generate_audio(
    book_id: int,
    payload: GenerateAudioRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = Repository.get_user_book(db, current_user.id, book_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    if book.status == "generating_audio":
        latest = Repository.get_latest_book_job(db, current_user.id, book.id)
        if latest and latest.status in ("queued", "running"):
            return job_to_response(latest)

    chapters = Repository.list_book_chapters(db, current_user.id, book.id)
    if not chapters:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Process the PDF before generating audio.",
        )

    mode_changed = payload.narration_mode is not None and payload.narration_mode != book.narration_mode
    if payload.narration_mode is not None:
        book.narration_mode = payload.narration_mode
    if payload.voice is not None:
        book.selected_voice = payload.voice
    if payload.speed is not None:
        book.playback_speed = payload.speed

    # Reset existing audio so a fresh generation reflects the chosen voice and narration mode
    delete_book_audio_dir(current_user.id, book.id)
    for ch in chapters:
        ch.audio_path = None
        ch.duration = 0.0
        ch.generation_status = "pending"
        if mode_changed or not ch.narration_text:
            ch.narration_text = await prepare_chapter_narration(
                extracted_text=ch.extracted_text,
                mode=book.narration_mode,
                chapter_title=ch.title,
                use_optional_enhancer=False,
            )

    book.total_duration = 0.0
    book.status = "generating_audio"
    book.status_message = None

    job = GenerationJob(
        user_id=current_user.id,
        book_id=book.id,
        job_type="audio_generation",
        status="queued",
        current_step="Queued for audio generation",
        total_steps=len(chapters),
        completed_steps=0,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    enqueue_audio_generation_job(job.id, current_user.id, book.id)
    return job_to_response(job)


@router.get("/books/{book_id}/audio")
def stream_book_audio(
    book_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    book = Repository.get_user_book(db, current_user.id, book_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    chapters = Repository.list_book_chapters(db, current_user.id, book.id)
    target = None
    if book.last_chapter_id:
        target = next((c for c in chapters if c.id == book.last_chapter_id and c.audio_path), None)
    if not target:
        target = next((c for c in chapters if c.audio_path and c.generation_status == "completed"), None)

    if not target or not target.audio_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No generated audio available for this book.")

    try:
        audio_file = resolve_user_file(current_user.id, target.audio_path)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    return build_audio_stream_response(audio_file, request)


@router.get("/books/{book_id}/chapters/{chapter_id}/audio")
def stream_chapter_audio(
    book_id: int,
    chapter_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    chapter = Repository.get_user_chapter(db, current_user.id, book_id, chapter_id)
    if not chapter:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")

    if not chapter.audio_path or chapter.generation_status != "completed":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio has not been generated for this chapter.")

    try:
        audio_file = resolve_user_file(current_user.id, chapter.audio_path)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    return build_audio_stream_response(audio_file, request)
