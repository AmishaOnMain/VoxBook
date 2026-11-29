import httpx

from app.config import settings
from app.services.text_normalizer import normalize_for_speech


class NarrationPreparationError(Exception):
    """Raised when an optional enhancement service is explicitly requested but unavailable."""


async def prepare_chapter_narration(
    extracted_text: str,
    mode: str = "faithful",
    chapter_title: str | None = None,
    use_optional_enhancer: bool = False,
) -> str:
    """
    Prepare chapter text for natural spoken narration.
    Always runs deterministic speech normalization without fabricating or summarizing content.
    """
    normalized = normalize_for_speech(
        extracted_text,
        mode=mode,
        chapter_title=chapter_title,
    )

    if not use_optional_enhancer:
        return normalized

    if not settings.LLM_API_URL or not settings.LLM_API_KEY or not settings.LLM_MODEL:
        raise NarrationPreparationError(
            "Optional language enhancement is not configured in the server environment. "
            "Standard deterministic narration preparation remains fully available."
        )

    system_prompt = (
        "You prepare document text for natural spoken narration. "
        "Strictly preserve the author's original meaning, facts, and structure. "
        "Do not summarize, omit information, or add new explanations. "
        "Only smooth awkward punctuation, line-wrap remnants, and abbreviations for clear speech."
    )

    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(
                settings.LLM_API_URL,
                headers={
                    "Authorization": f"Bearer {settings.LLM_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.LLM_MODEL,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": normalized[:12000]},
                    ],
                    "temperature": 0.1,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            enhanced = data["choices"][0]["message"]["content"].strip()
            return enhanced or normalized
    except Exception as exc:
        raise NarrationPreparationError(f"Optional narration enhancer request failed: {exc}") from exc
