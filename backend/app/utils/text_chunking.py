import re
from typing import List


SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'\(\[])")


def split_text_for_tts(text: str, max_chars: int = 1400) -> List[str]:
    """Split text into speech-friendly chunks without breaking sentences mid-way."""
    cleaned = (text or "").strip()
    if not cleaned:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n{2,}", cleaned) if p.strip()]
    chunks: List[str] = []
    current_parts: List[str] = []
    current_len = 0

    def flush_current():
        nonlocal current_parts, current_len
        if current_parts:
            chunks.append("\n\n".join(current_parts))
            current_parts = []
            current_len = 0

    for para in paragraphs:
        if len(para) <= max_chars:
            added_len = len(para) + (2 if current_parts else 0)
            if current_len + added_len <= max_chars:
                current_parts.append(para)
                current_len += added_len
            else:
                flush_current()
                current_parts.append(para)
                current_len = len(para)
            continue

        # Paragraph exceeds max_chars; split along sentence boundaries
        flush_current()
        sentences = SENTENCE_SPLIT_RE.split(para)
        sent_buf: List[str] = []
        sent_len = 0

        for sent in sentences:
            sent = sent.strip()
            if not sent:
                continue

            if len(sent) > max_chars:
                if sent_buf:
                    chunks.append(" ".join(sent_buf))
                    sent_buf = []
                    sent_len = 0
                # Very long single sentence: split cleanly on commas/semicolons/spaces
                words = sent.split(" ")
                word_buf: List[str] = []
                word_len = 0
                for w in words:
                    w_add = len(w) + (1 if word_buf else 0)
                    if word_len + w_add <= max_chars:
                        word_buf.append(w)
                        word_len += w_add
                    else:
                        if word_buf:
                            chunks.append(" ".join(word_buf))
                        word_buf = [w]
                        word_len = len(w)
                if word_buf:
                    chunks.append(" ".join(word_buf))
                continue

            s_add = len(sent) + (1 if sent_buf else 0)
            if sent_len + s_add <= max_chars:
                sent_buf.append(sent)
                sent_len += s_add
            else:
                if sent_buf:
                    chunks.append(" ".join(sent_buf))
                sent_buf = [sent]
                sent_len = len(sent)

        if sent_buf:
            chunks.append(" ".join(sent_buf))

    flush_current()
    return chunks
