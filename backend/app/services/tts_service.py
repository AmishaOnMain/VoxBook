from abc import ABC, abstractmethod
import asyncio
from pathlib import Path
import time
from typing import Dict, List

import edge_tts

from app.config import settings


class TTSServiceError(Exception):
    """Raised when the speech synthesis provider fails."""


class TTSProvider(ABC):
    @abstractmethod
    async def list_voices(self) -> List[Dict[str, str]]:
        raise NotImplementedError

    @abstractmethod
    async def synthesize_to_file(
        self,
        text: str,
        voice: str,
        output_path: Path,
        rate_percent: int = 0,
    ) -> None:
        raise NotImplementedError


class EdgeTTSProvider(TTSProvider):
    def __init__(self) -> None:
        self._voices_cache: List[Dict[str, str]] = []
        self._voices_cached_at: float = 0.0
        self._cache_ttl_seconds: float = 3600.0

    async def list_voices(self) -> List[Dict[str, str]]:
        now = time.monotonic()
        if self._voices_cache and (now - self._voices_cached_at) < self._cache_ttl_seconds:
            return self._voices_cache

        try:
            raw_voices = await edge_tts.list_voices()
        except Exception as exc:
            if self._voices_cache:
                return self._voices_cache
            raise TTSServiceError(
                f"Unable to fetch available speech voices from Edge TTS: {exc}"
            ) from exc

        formatted: List[Dict[str, str]] = []
        for v in raw_voices:
            short_name = v.get("ShortName", "")
            if not short_name:
                continue
            formatted.append(
                {
                    "short_name": short_name,
                    "friendly_name": v.get("FriendlyName", short_name),
                    "locale": v.get("Locale", ""),
                    "gender": v.get("Gender", "Neutral"),
                }
            )

        formatted.sort(key=lambda item: (item["locale"], item["short_name"]))
        self._voices_cache = formatted
        self._voices_cached_at = now
        return formatted

    async def synthesize_to_file(
        self,
        text: str,
        voice: str,
        output_path: Path,
        rate_percent: int = 0,
    ) -> None:
        cleaned = (text or "").strip()
        if not cleaned:
            raise TTSServiceError("Cannot synthesize empty text chunk.")

        output_path.parent.mkdir(parents=True, exist_ok=True)
        rate_str = f"{rate_percent:+d}%"

        last_error: Exception | None = None
        for attempt in range(3):
            try:
                communicate = edge_tts.Communicate(
                    text=cleaned,
                    voice=voice,
                    rate=rate_str,
                )
                await communicate.save(str(output_path))
                if not output_path.exists() or output_path.stat().st_size == 0:
                    raise TTSServiceError("Speech provider returned an empty audio file.")
                return
            except Exception as exc:
                last_error = exc
                if output_path.exists():
                    output_path.unlink(missing_ok=True)
                if attempt < 2:
                    await asyncio.sleep(1.2 * (attempt + 1))

        raise TTSServiceError(f"Speech generation failed after retries: {last_error}")


def get_tts_provider() -> TTSProvider:
    if settings.TTS_PROVIDER.lower() == "edge":
        return _edge_provider
    raise TTSServiceError(f"Unsupported TTS provider: {settings.TTS_PROVIDER}")


_edge_provider = EdgeTTSProvider()
