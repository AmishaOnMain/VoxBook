import asyncio
from datetime import datetime, timezone
from pathlib import Path
import shutil
import tempfile
from typing import Dict

from app.database.connection import SessionLocal
from app.database.models import Book, Chapter, GenerationJob
from app.services.audio_service import combine_mp3_segments, measure_mp3_duration
from app.services.narration_service import prepare_chapter_narration
from app.services.storage_service import build_user_audio_path, resolve_user_file
from app.services.tts_service import get_tts_provider
from app.utils.text_chunking import split_text_for_tts


_active_tasks: Dict[int, asyncio.Task] = {}


def _speed_to_rate_percent(speed: float) -> int:
    # Edge TTS supports rate percentages cleanly; keep TTS generation at natural 1.0x
    # and apply user's 0.75x..2.0x playback speed dynamically in the player, OR
    # honor default generation rate 0% so player speed control works predictably.
    return 0


def recover_interrupted_jobs() -> None:
    db = SessionLocal()
    try:
        stale_jobs = (
            db.query(GenerationJob)
            .filter(GenerationJob.status.in_(["queued", "running"]))
            .all()
        )
        for job in stale_jobs:
            job.status = "failed"
            job.error_message = "Audio generation was interrupted when the server restarted. Click Retry to resume."
            job.updated_at = datetime.now(timezone.utc)
            book = db.query(Book).filter(Book.id == job.book_id).first()
            if book and book.status == "generating_audio":
                book.status = "failed"
                book.status_message = job.error_message
        db.commit()
    finally:
        db.close()


async def _run_audio_generation(job_id: int, user_id: int, book_id: int) -> None:
    db = SessionLocal()
    temp_root = Path(tempfile.mkdtemp(prefix=f"voxbook_job_{job_id}_"))
    try:
        job = db.query(GenerationJob).filter(GenerationJob.id == job_id, GenerationJob.user_id == user_id).first()
        book = db.query(Book).filter(Book.id == book_id, Book.user_id == user_id).first()
        if not job or not book:
            return

        chapters = (
            db.query(Chapter)
            .filter(Chapter.book_id == book.id)
            .order_by(Chapter.chapter_number.asc())
            .all()
        )
        if not chapters:
            job.status = "failed"
            job.error_message = "No chapters found to generate audio."
            book.status = "failed"
            book.status_message = job.error_message
            db.commit()
            return

        job.status = "running"
        job.error_message = None
        book.status = "generating_audio"
        book.status_message = None
        db.commit()

        # Prepare narration text for any chapter missing it, and count total chunks
        chapter_chunks: Dict[int, list[str]] = {}
        pending_chapters: list[Chapter] = []

        for ch in chapters:
            # Reuse completed chapters that already have a valid audio file on disk during retry
            if ch.generation_status == "completed" and ch.audio_path:
                try:
                    existing_path = resolve_user_file(user_id, ch.audio_path)
                    if existing_path.exists() and existing_path.stat().st_size > 0:
                        continue
                except Exception:
                    pass

            if not (ch.narration_text and ch.narration_text.strip()):
                ch.narration_text = await prepare_chapter_narration(
                    ch.extracted_text,
                    mode=book.narration_mode,
                    chapter_title=ch.title,
                    use_optional_enhancer=False,
                )

            chunks = split_text_for_tts(ch.narration_text or "", max_chars=1400)
            if not chunks:
                ch.generation_status = "completed"
                ch.duration = 0.0
                continue
            chapter_chunks[ch.id] = chunks
            pending_chapters.append(ch)

        total_chunks = sum(len(v) for v in chapter_chunks.values())
        job.total_steps = max(total_chunks, 1)
        job.completed_steps = 0
        job.current_step = "Preparing speech synthesis..."
        db.commit()

        tts = get_tts_provider()
        completed_chunks = 0
        rate_percent = _speed_to_rate_percent(book.playback_speed)

        for ch in pending_chapters:
            chunks = chapter_chunks[ch.id]
            ch.generation_status = "generating"
            db.commit()

            ch_temp_dir = temp_root / f"ch_{ch.id}"
            ch_temp_dir.mkdir(parents=True, exist_ok=True)
            segment_paths: list[Path] = []

            try:
                for idx, chunk_text in enumerate(chunks, start=1):
                    job.current_step = f"{ch.title} (part {idx} of {len(chunks)})"
                    db.commit()

                    seg_path = ch_temp_dir / f"seg_{idx:04d}.mp3"
                    await tts.synthesize_to_file(
                        text=chunk_text,
                        voice=book.selected_voice,
                        output_path=seg_path,
                        rate_percent=rate_percent,
                    )
                    segment_paths.append(seg_path)
                    completed_chunks += 1
                    job.completed_steps = completed_chunks
                    job.updated_at = datetime.now(timezone.utc)
                    db.commit()

                rel_audio_path, dest_audio_path = build_user_audio_path(
                    user_id=user_id,
                    book_id=book.id,
                    chapter_number=ch.chapter_number,
                    extension=".mp3",
                )
                duration = await asyncio.to_thread(combine_mp3_segments, segment_paths, dest_audio_path)
                if duration <= 0:
                    duration = measure_mp3_duration(dest_audio_path)

                ch.audio_path = rel_audio_path
                ch.duration = duration
                ch.generation_status = "completed"
                db.commit()

            except Exception as exc:
                ch.generation_status = "failed"
                job.status = "failed"
                job.error_message = f"Failed on {ch.title}: {exc}"
                book.status = "failed"
                book.status_message = job.error_message
                db.commit()
                return

        # All chapters finished successfully
        all_chapters = (
            db.query(Chapter)
            .filter(Chapter.book_id == book.id)
            .order_by(Chapter.chapter_number.asc())
            .all()
        )
        book.total_duration = round(sum(c.duration for c in all_chapters), 2)
        book.status = "ready_to_listen"
        book.status_message = None
        if not book.last_chapter_id and all_chapters:
            book.last_chapter_id = all_chapters[0].id

        job.status = "completed"
        job.completed_steps = job.total_steps
        job.current_step = "Audio generation complete"
        job.updated_at = datetime.now(timezone.utc)
        db.commit()

    except Exception as exc:
        try:
            job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
            book = db.query(Book).filter(Book.id == book_id).first()
            if job:
                job.status = "failed"
                job.error_message = str(exc)
            if book:
                book.status = "failed"
                book.status_message = str(exc)
            db.commit()
        except Exception:
            pass
    finally:
        shutil.rmtree(temp_root, ignore_errors=True)
        _active_tasks.pop(job_id, None)
        db.close()


def enqueue_audio_generation_job(job_id: int, user_id: int, book_id: int) -> None:
    if job_id in _active_tasks and not _active_tasks[job_id].done():
        return
    task = asyncio.create_task(_run_audio_generation(job_id, user_id, book_id))
    _active_tasks[job_id] = task
