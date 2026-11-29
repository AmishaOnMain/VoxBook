import hashlib
import html
import textwrap
from typing import Optional


# Restrained editorial cover themes aligned with VoxBook's dark luxury aesthetic
COVER_PALETTES = [
    {"bg": "#1F2221", "panel": "#282C2A", "accent": "#C69A55", "rule": "#484D4A", "text": "#F1EEE8", "muted": "#A7A6A0"},
    {"bg": "#231F20", "panel": "#2D2729", "accent": "#C69A55", "rule": "#524649", "text": "#F1EEE8", "muted": "#B0A9A5"},
    {"bg": "#1D2227", "panel": "#262C33", "accent": "#D5AC70", "rule": "#444E59", "text": "#F1EEE8", "muted": "#A3ABB3"},
    {"bg": "#22211D", "panel": "#2C2A24", "accent": "#C69A55", "rule": "#4E4A3F", "text": "#F1EEE8", "muted": "#ABA89E"},
    {"bg": "#1E2421", "panel": "#272F2B", "accent": "#C69A55", "rule": "#44524B", "text": "#F1EEE8", "muted": "#A3AEA8"},
]


def _pick_palette(seed_str: str) -> dict:
    digest = hashlib.sha256(seed_str.encode("utf-8")).hexdigest()
    idx = int(digest[:8], 16) % len(COVER_PALETTES)
    pattern = int(digest[8:12], 16) % 3
    return {**COVER_PALETTES[idx], "pattern": pattern, "digest": digest}


def generate_editorial_cover_svg(title: str, author: Optional[str] = None, seed: Optional[str] = None) -> str:
    """Generate a deterministic, restrained typographic SVG book cover."""
    clean_title = (title or "Untitled Volume").strip()
    clean_author = (author or "Personal Edition").strip()
    palette = _pick_palette(f"{clean_title}|{clean_author}|{seed or ''}")

    wrapped_lines = textwrap.wrap(clean_title, width=18)[:4]
    if len(textwrap.wrap(clean_title, width=18)) > 4 and wrapped_lines:
        wrapped_lines[-1] = wrapped_lines[-1][:15].rstrip() + "..."

    title_svg_lines = []
    start_y = 195 - (len(wrapped_lines) - 1) * 16
    for i, line in enumerate(wrapped_lines):
        y = start_y + i * 38
        escaped = html.escape(line)
        title_svg_lines.append(
            f'<text x="48" y="{y}" font-family="\'DM Serif Display\', Georgia, \'Times New Roman\', serif" '
            f'font-size="28" font-weight="400" fill="{palette["text"]}" letter-spacing="0.2">{escaped}</text>'
        )

    author_escaped = html.escape(clean_author[:34])
    monogram = html.escape((clean_title[:1] or "V").upper())

    pattern_id = palette["pattern"]
    if pattern_id == 0:
        motif = (
            f'<circle cx="290" cy="400" r="95" fill="none" stroke="{palette["rule"]}" stroke-width="1" opacity="0.55"/>'
            f'<circle cx="290" cy="400" r="65" fill="none" stroke="{palette["accent"]}" stroke-width="1" opacity="0.45"/>'
            f'<line x1="48" y1="400" x2="210" y2="400" stroke="{palette["rule"]}" stroke-width="1"/>'
        )
    elif pattern_id == 1:
        motif = (
            f'<rect x="48" y="340" width="264" height="108" fill="none" stroke="{palette["rule"]}" stroke-width="1" opacity="0.6"/>'
            f'<line x1="48" y1="364" x2="312" y2="364" stroke="{palette["rule"]}" stroke-width="0.75" opacity="0.45"/>'
            f'<line x1="180" y1="340" x2="180" y2="448" stroke="{palette["accent"]}" stroke-width="0.9" opacity="0.5"/>'
        )
    else:
        motif = (
            f'<line x1="48" y1="355" x2="312" y2="355" stroke="{palette["rule"]}" stroke-width="1" opacity="0.6"/>'
            f'<line x1="48" y1="370" x2="240" y2="370" stroke="{palette["accent"]}" stroke-width="1.2" opacity="0.65"/>'
            f'<line x1="48" y1="385" x2="280" y2="385" stroke="{palette["rule"]}" stroke-width="1" opacity="0.4"/>'
            f'<rect x="268" y="395" width="44" height="44" fill="none" stroke="{palette["rule"]}" stroke-width="1"/>'
        )

    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 520" width="360" height="520">
  <rect width="360" height="520" fill="{palette["bg"]}"/>
  <rect x="16" y="16" width="328" height="488" fill="{palette["panel"]}" stroke="{palette["rule"]}" stroke-width="1"/>
  <rect x="26" y="26" width="308" height="468" fill="none" stroke="{palette["rule"]}" stroke-width="0.6" opacity="0.65"/>
  <line x1="36" y1="26" x2="36" y2="494" stroke="{palette["rule"]}" stroke-width="0.75" opacity="0.45"/>

  <text x="48" y="66" font-family="Inter, -apple-system, sans-serif" font-size="10" font-weight="500" letter-spacing="3.2" fill="{palette["accent"]}">VOXBOOK EDITION</text>
  <line x1="48" y1="82" x2="112" y2="82" stroke="{palette["accent"]}" stroke-width="1.5"/>

  {''.join(title_svg_lines)}

  <text x="48" y="302" font-family="Inter, -apple-system, sans-serif" font-size="12" font-weight="400" letter-spacing="0.8" fill="{palette["muted"]}">{author_escaped}</text>

  {motif}

  <text x="48" y="468" font-family="\'DM Serif Display\', Georgia, serif" font-size="18" fill="{palette["accent"]}" opacity="0.85">{monogram}</text>
  <text x="312" y="466" text-anchor="end" font-family="Inter, -apple-system, sans-serif" font-size="9" letter-spacing="2" fill="{palette["muted"]}">AUDIOBOOK</text>
</svg>'''
    return svg
