import re


ORDINALS = {
    1: "first", 2: "second", 3: "third", 4: "fourth", 5: "fifth",
    6: "sixth", 7: "seventh", 8: "eighth", 9: "ninth", 10: "tenth",
    11: "eleventh", 12: "twelfth", 13: "thirteenth", 14: "fourteenth",
    15: "fifteenth", 16: "sixteenth", 17: "seventeenth", 18: "eighteenth",
    19: "nineteenth", 20: "twentieth",
}

UNITS_MAP = {
    "km": "kilometers",
    "kg": "kilograms",
    "mg": "milligrams",
    "cm": "centimeters",
    "mm": "millimeters",
    "ms": "milliseconds",
    "hrs": "hours",
    "hr": "hour",
    "mins": "minutes",
    "min": "minutes",
    "sec": "seconds",
    "secs": "seconds",
    "gb": "gigabytes",
    "mb": "megabytes",
    "kb": "kilobytes",
    "tb": "terabytes",
    "hz": "hertz",
    "khz": "kilohertz",
    "mhz": "megahertz",
    "ghz": "gigahertz",
    "mph": "miles per hour",
    "kph": "kilometers per hour",
    "ml": "milliliters",
    "m": "meters",
    "g": "grams",
    "l": "liters",
}

STUDY_SYMBOLS = {
    "≈": " approximately equals ",
    "≠": " is not equal to ",
    "≤": " is less than or equal to ",
    "≥": " is greater than or equal to ",
    "→": " leads to ",
    "⇒": " implies ",
    "±": " plus or minus ",
    "∞": " infinity ",
    "∑": " the sum of ",
    "Δ": " delta ",
    "λ": " lambda ",
    "μ": " mu ",
    "σ": " sigma ",
    "θ": " theta ",
    "π": " pi ",
}


def _ordinal_word(num: int) -> str:
    if num in ORDINALS:
        return ORDINALS[num]
    if 21 <= num <= 99:
        tens_names = {
            2: "twenty", 3: "thirty", 4: "forty", 5: "fifty",
            6: "sixty", 7: "seventy", 8: "eighty", 9: "ninety",
        }
        ones_ord = {
            1: "first", 2: "second", 3: "third", 4: "fourth", 5: "fifth",
            6: "sixth", 7: "seventh", 8: "eighth", 9: "ninth",
        }
        tens, ones = divmod(num, 10)
        if ones == 0:
            return tens_names[tens][:-1] + "ieth"
        return f"{tens_names[tens]}-{ones_ord[ones]}"
    return str(num)


def _expand_currency(match: re.Match) -> str:
    symbol = match.group(1)
    amount = match.group(2).replace(",", "")
    unit_map = {
        "$": ("dollar", "dollars", "cent", "cents"),
        "₹": ("rupee", "rupees", "paisa", "paise"),
        "€": ("euro", "euros", "cent", "cents"),
        "£": ("pound", "pounds", "penny", "pence"),
    }
    singular, plural, sub_s, sub_p = unit_map.get(symbol, ("unit", "units", "subunit", "subunits"))

    if "." in amount:
        whole_str, frac_str = amount.split(".", 1)
        whole = int(whole_str) if whole_str else 0
        frac = int(frac_str[:2].ljust(2, "0"))
        main_unit = singular if whole == 1 else plural
        if frac == 0:
            return f"{whole} {main_unit}"
        sub_unit = sub_s if frac == 1 else sub_p
        return f"{whole} {main_unit} and {frac} {sub_unit}"

    whole = int(amount)
    main_unit = singular if whole == 1 else plural
    return f"{whole} {main_unit}"


def normalize_for_speech(text: str, mode: str = "faithful", chapter_title: str | None = None) -> str:
    """Deterministically normalize extracted text for natural spoken narration."""
    if not text:
        return ""

    out = text

    # Clean bracketed numeric citation clusters like [1], [2, 3] so TTS reads smoothly
    out = re.sub(r"\s*\[\d+(?:\s*[-,–]\s*\d+)*\]", "", out)

    # Replace raw URLs with a brief spoken cue instead of spelling characters
    out = re.sub(r"https?://\S+", "the referenced web link", out)

    # Context-aware abbreviations
    out = re.sub(r"\b(?:i\.e\.|I\.E\.),?", "that is,", out)
    out = re.sub(r"\b(?:e\.g\.|E\.G\.),?", "for example,", out)
    out = re.sub(r"\betc\.(?=\s|$|[,;])", "and so on", out, flags=re.IGNORECASE)
    out = re.sub(r"\bet al\.", "and others", out, flags=re.IGNORECASE)
    out = re.sub(r"\bvs\.\s+", "versus ", out, flags=re.IGNORECASE)
    out = re.sub(r"\bapprox\.\s*", "approximately ", out, flags=re.IGNORECASE)
    out = re.sub(r"\bDr\.\s+([A-Z][a-z]+)", r"Doctor \1", out)
    out = re.sub(r"\bProf\.\s+([A-Z][a-z]+)", r"Professor \1", out)
    out = re.sub(r"\bMr\.\s+([A-Z][a-z]+)", r"Mister \1", out)
    out = re.sub(r"\bMrs\.\s+([A-Z][a-z]+)", r"Missus \1", out)
    out = re.sub(r"\bMs\.\s+([A-Z][a-z]+)", r"Miz \1", out)
    out = re.sub(r"\bFig\.\s*(\d+)", r"Figure \1", out, flags=re.IGNORECASE)
    out = re.sub(r"\bEq\.\s*(\d+)", r"Equation \1", out, flags=re.IGNORECASE)
    out = re.sub(r"\bCh\.\s*(\d+)", r"Chapter \1", out, flags=re.IGNORECASE)
    out = re.sub(r"\bpp\.\s*(\d+)", r"pages \1", out, flags=re.IGNORECASE)
    out = re.sub(r"\bp\.\s*(\d+)", r"page \1", out, flags=re.IGNORECASE)

    # Currency: ₹500, $12.50, €20, £10
    out = re.sub(r"([₹$€£])\s*(\d[\d,]*(?:\.\d{1,2})?)", _expand_currency, out)
    out = re.sub(r"\bRs\.?\s*(\d[\d,]*)", r"\1 rupees", out)

    # Percentages: 15% -> 15 percent
    out = re.sub(r"(\d+(?:\.\d+)?)\s*%", r"\1 percent", out)

    # Temperature
    out = re.sub(r"(-?\d+(?:\.\d+)?)\s*°\s*C\b", r"\1 degrees Celsius", out)
    out = re.sub(r"(-?\d+(?:\.\d+)?)\s*°\s*F\b", r"\1 degrees Fahrenheit", out)

    # Ordinals: 1st, 2nd, 3rd, 4th...
    def _replace_ordinal(m: re.Match) -> str:
        num = int(m.group(1))
        if 1 <= num <= 99:
            return _ordinal_word(num)
        return m.group(0)

    out = re.sub(r"\b(\d{1,2})(?:st|nd|rd|th)\b", _replace_ordinal, out)

    # Units preceded by numbers
    def _replace_unit(m: re.Match) -> str:
        num = m.group(1)
        unit = m.group(2).lower()
        spoken = UNITS_MAP.get(unit)
        if not spoken:
            return m.group(0)
        if num == "1" and spoken.endswith("s") and spoken not in {"celsius"}:
            spoken = spoken[:-1]
        return f"{num} {spoken}"

    unit_pattern = "|".join(sorted(UNITS_MAP.keys(), key=len, reverse=True))
    out = re.sub(rf"\b(\d+(?:\.\d+)?)\s*({unit_pattern})\b", _replace_unit, out, flags=re.IGNORECASE)

    # Replace standalone '&' with 'and'
    out = re.sub(r"\s+&\s+", " and ", out)

    # Normalize em-dashes and spacing for smoother phrasing
    out = re.sub(r"\s*—\s*", ", ", out)
    out = re.sub(r"\s+--\s+", ", ", out)

    if mode == "study":
        for sym, spoken in STUDY_SYMBOLS.items():
            out = out.replace(sym, spoken)
        # Add brief reflective pause after colons introducing definitions/lists
        out = re.sub(r":\s*\n", ".\n\n", out)
        # Convert bullet symbols into clean spoken cadence
        out = re.sub(r"(?m)^[•*-]\s+", "Point: ", out)
        if chapter_title:
            clean_ch = chapter_title.strip().rstrip(".")
            if not out.lstrip().lower().startswith(clean_ch.lower()):
                out = f"Section: {clean_ch}.\n\n{out}"

    # Collapse excessive spaces while preserving paragraph breaks
    paragraphs = [re.sub(r"[ \t]{2,}", " ", p).strip() for p in re.split(r"\n{2,}", out)]
    return "\n\n".join(p for p in paragraphs if p)
