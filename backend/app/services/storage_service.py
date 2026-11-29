from pathlib import Path
import shutil
import uuid
from typing import Dict

from app.config import settings


def get_user_root(user_id: int) -> Path:
    root = (settings.storage_root / "users" / str(user_id)).resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root


def get_user_subdir(user_id: int, subdir: str) -> Path:
    if subdir not in {"uploads", "audio", "covers"}:
        raise ValueError(f"Unsupported storage subdirectory: {subdir}")
    path = (get_user_root(user_id) / subdir).resolve()
    path.mkdir(parents=True, exist_ok=True)
    return path


def resolve_user_file(user_id: int, relative_path: str) -> Path:
    """Resolve a stored relative path and verify it belongs strictly to the user's storage root."""
    if not relative_path:
        raise ValueError("Empty file path")
    user_root = get_user_root(user_id)
    storage_root = settings.storage_root.resolve()
    candidate = (storage_root / relative_path).resolve()

    try:
        candidate.relative_to(user_root)
    except ValueError as exc:
        raise PermissionError("Access denied: file path outside user storage boundary.") from exc

    return candidate


def save_user_upload(user_id: int, content: bytes, extension: str = ".pdf") -> str:
    uploads_dir = get_user_subdir(user_id, "uploads")
    unique_name = f"{uuid.uuid4().hex}{extension}"
    target = (uploads_dir / unique_name).resolve()
    target.write_bytes(content)
    return target.relative_to(settings.storage_root.resolve()).as_posix()


def build_user_audio_path(user_id: int, book_id: int, chapter_number: int, extension: str = ".mp3") -> tuple[str, Path]:
    audio_dir = (get_user_subdir(user_id, "audio") / f"book_{book_id}").resolve()
    audio_dir.mkdir(parents=True, exist_ok=True)
    unique_name = f"chapter_{chapter_number:03d}_{uuid.uuid4().hex[:8]}{extension}"
    target = (audio_dir / unique_name).resolve()
    rel = target.relative_to(settings.storage_root.resolve()).as_posix()
    return rel, target


def save_user_cover(user_id: int, svg_content: str, book_id: int) -> str:
    covers_dir = get_user_subdir(user_id, "covers")
    unique_name = f"cover_{book_id}_{uuid.uuid4().hex[:8]}.svg"
    target = (covers_dir / unique_name).resolve()
    target.write_text(svg_content, encoding="utf-8")
    return target.relative_to(settings.storage_root.resolve()).as_posix()


def delete_stored_file(user_id: int, relative_path: str | None) -> None:
    if not relative_path:
        return
    try:
        target = resolve_user_file(user_id, relative_path)
        if target.exists() and target.is_file():
            target.unlink()
    except Exception:
        pass


def delete_book_audio_dir(user_id: int, book_id: int) -> None:
    try:
        audio_dir = (get_user_subdir(user_id, "audio") / f"book_{book_id}").resolve()
        user_root = get_user_root(user_id)
        audio_dir.relative_to(user_root)
        if audio_dir.exists() and audio_dir.is_dir():
            shutil.rmtree(audio_dir, ignore_errors=True)
    except Exception:
        pass


def delete_user_storage(user_id: int) -> None:
    user_root = (settings.storage_root / "users" / str(user_id)).resolve()
    storage_root = settings.storage_root.resolve()
    try:
        user_root.relative_to(storage_root)
    except ValueError:
        return
    if user_root.exists() and user_root.is_dir():
        shutil.rmtree(user_root, ignore_errors=True)


def get_user_storage_stats(user_id: int) -> Dict[str, int]:
    stats = {
        "total_bytes": 0,
        "uploads_bytes": 0,
        "audio_bytes": 0,
        "covers_bytes": 0,
        "file_count": 0,
    }
    user_root = get_user_root(user_id)
    for subdir in ("uploads", "audio", "covers"):
        folder = user_root / subdir
        if not folder.exists():
            continue
        subtotal = 0
        for p in folder.rglob("*"):
            if p.is_file():
                size = p.stat().st_size
                subtotal += size
                stats["file_count"] += 1
        stats[f"{subdir}_bytes"] = subtotal
        stats["total_bytes"] += subtotal
    return stats
