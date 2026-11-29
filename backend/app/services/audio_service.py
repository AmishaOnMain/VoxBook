from pathlib import Path
from typing import Iterator, List, Tuple
from fastapi import HTTPException, Request, status
from fastapi.responses import StreamingResponse
from mutagen.mp3 import MP3


def _strip_id3_tags(mp3_bytes: bytes) -> bytes:
    """Strip optional ID3v2 header and ID3v1 footer when concatenating uniform MP3 segments."""
    data = mp3_bytes
    if len(data) >= 10 and data[:3] == b"ID3":
        # Synchsafe 4-byte tag size at bytes 6..9
        size_bytes = data[6:10]
        tag_size = (
            ((size_bytes[0] & 0x7F) << 21)
            | ((size_bytes[1] & 0x7F) << 14)
            | ((size_bytes[2] & 0x7F) << 7)
            | (size_bytes[3] & 0x7F)
        )
        offset = 10 + tag_size
        if offset < len(data):
            data = data[offset:]

    if len(data) >= 128 and data[-128:-125] == b"TAG":
        data = data[:-128]
    return data


def combine_mp3_segments(segment_paths: List[Path], destination: Path) -> float:
    """Combine ordered MP3 chunk files into a single MP3 file and return duration in seconds."""
    if not segment_paths:
        raise ValueError("No audio segments provided to combine.")

    destination.parent.mkdir(parents=True, exist_ok=True)
    with open(destination, "wb") as out_f:
        for idx, seg in enumerate(segment_paths):
            raw = seg.read_bytes()
            if idx > 0:
                raw = _strip_id3_tags(raw)
            out_f.write(raw)

    return measure_mp3_duration(destination)


def measure_mp3_duration(mp3_path: Path) -> float:
    if not mp3_path.exists():
        return 0.0
    try:
        audio = MP3(str(mp3_path))
        return round(float(audio.info.length), 2)
    except Exception:
        return 0.0


def _iter_file_range(file_path: Path, start: int, end: int, chunk_size: int = 65536) -> Iterator[bytes]:
    with open(file_path, "rb") as f:
        f.seek(start)
        remaining = end - start + 1
        while remaining > 0:
            read_len = min(chunk_size, remaining)
            data = f.read(read_len)
            if not data:
                break
            remaining -= len(data)
            yield data


def _parse_range_header(range_header: str, file_size: int) -> Tuple[int, int]:
    if not range_header.startswith("bytes="):
        raise HTTPException(status_code=status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE)
    spec = range_header[6:].strip().split(",")[0].strip()
    if "-" not in spec:
        raise HTTPException(status_code=status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE)

    start_str, end_str = spec.split("-", 1)
    if start_str == "":
        # Suffix range: bytes=-500
        suffix_len = int(end_str)
        start = max(0, file_size - suffix_len)
        end = file_size - 1
    else:
        start = int(start_str)
        end = int(end_str) if end_str else file_size - 1

    if start < 0 or end >= file_size or start > end:
        raise HTTPException(
            status_code=status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE,
            headers={"Content-Range": f"bytes */{file_size}"},
        )
    return start, end


def build_audio_stream_response(file_path: Path, request: Request) -> StreamingResponse:
    if not file_path.exists() or not file_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio file not found.")

    file_size = file_path.stat().st_size
    if file_size == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio file is empty.")

    range_header = request.headers.get("range")
    if range_header:
        start, end = _parse_range_header(range_header, file_size)
        content_length = end - start + 1
        headers = {
            "Content-Range": f"bytes {start}-{end}/{file_size}",
            "Accept-Ranges": "bytes",
            "Content-Length": str(content_length),
            "Cache-Control": "private, max-age=3600",
        }
        return StreamingResponse(
            _iter_file_range(file_path, start, end),
            status_code=status.HTTP_206_PARTIAL_CONTENT,
            media_type="audio/mpeg",
            headers=headers,
        )

    headers = {
        "Accept-Ranges": "bytes",
        "Content-Length": str(file_size),
        "Cache-Control": "private, max-age=3600",
    }
    return StreamingResponse(
        _iter_file_range(file_path, 0, file_size - 1),
        status_code=status.HTTP_200_OK,
        media_type="audio/mpeg",
        headers=headers,
    )
