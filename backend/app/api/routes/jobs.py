from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.serializers import job_to_response
from app.database.connection import get_db
from app.database.models import GenerationJob, User
from app.database.repository import Repository
from app.schemas.audio import GenerationJobResponse
from app.services.auth_service import get_current_user, verify_csrf_if_cookie_auth
from app.workers.audio_worker import enqueue_audio_generation_job


router = APIRouter(prefix="/api/jobs", tags=["Jobs"])


@router.get("/{job_id}", response_model=GenerationJobResponse)
def get_job_status(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    job = Repository.get_user_job(db, current_user.id, job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Generation job not found.")
    return job_to_response(job)


@router.post(
    "/{job_id}/retry",
    response_model=GenerationJobResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(verify_csrf_if_cookie_auth)],
)
def retry_job(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    job = Repository.get_user_job(db, current_user.id, job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Generation job not found.")

    book = Repository.get_user_book(db, current_user.id, job.book_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    if job.status in ("queued", "running"):
        return job_to_response(job)

    new_job = GenerationJob(
        user_id=current_user.id,
        book_id=book.id,
        job_type="audio_generation",
        status="queued",
        current_step="Retrying audio generation",
        total_steps=max(book.total_chapters, 1),
        completed_steps=0,
    )
    book.status = "generating_audio"
    book.status_message = None

    db.add(new_job)
    db.commit()
    db.refresh(new_job)

    enqueue_audio_generation_job(new_job.id, current_user.id, book.id)
    return job_to_response(new_job)
