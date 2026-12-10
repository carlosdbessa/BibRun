"""Funções de normalização: nomes, tempos, distâncias, géneros."""
from __future__ import annotations

import re
import unicodedata

_SPACES = re.compile(r"\s+")


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def norm_name(name: str) -> str:
    """'  JOÃO  da Silva ' -> 'joao da silva' (chave de comparação)."""
    s = strip_accents(name or "").lower()
    s = re.sub(r"[^a-z0-9' -]", " ", s)
    return _SPACES.sub(" ", s).strip()


def display_name(name: str) -> str:
    """'JOÃO DA SILVA' -> 'João da Silva'. Mantém nomes que já vêm em capitalização mista."""
    name = _SPACES.sub(" ", (name or "").strip())
    letters = re.sub(r"[ªº]", "", name)
    if name and (letters.isupper() or letters.islower()):
        small = {"da", "de", "do", "das", "dos", "e"}
        parts = [p.lower() if p.lower() in small and i > 0 else p.capitalize()
                 for i, p in enumerate(name.split(" "))]
        return " ".join(parts)
    return name


def slugify(s: str) -> str:
    s = norm_name(s).replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


_TIME_RE = re.compile(r"^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$")


def parse_time_ms(value) -> int | None:
    """Aceita 'hh:mm:ss', 'mm:ss', 'hh:mm:ss.fff', '0:51:38.905'. Devolve milissegundos ou None."""
    if value is None:
        return None
    s = str(value).strip()
    if not s or s in {"-", "--", "00:00:00", "0:00:00"}:
        return None
    m = _TIME_RE.match(s)
    if not m:
        return None
    h, mi, se, frac = m.groups()
    h = int(h or 0)
    ms = int((frac or "0").ljust(3, "0")[:3])
    total = ((h * 60 + int(mi)) * 60 + int(se)) * 1000 + ms
    return total or None


def format_ms(ms: int | None) -> str:
    if ms is None:
        return "-"
    s = ms // 1000
    return f"{s // 3600}:{s % 3600 // 60:02d}:{s % 60:02d}"


# Tolerância: percursos anunciados como 10 km raramente têm exatamente 10 000 m nos dados.
_CLASSES = [
    ("5K", 5000, 150),
    ("10K", 10000, 300),
    ("15K", 15000, 400),
    ("HALF", 21097, 500),
    ("MARATHON", 42195, 800),
]


def classify_distance(distance_m: int) -> str:
    for code, ref, tol in _CLASSES:
        if abs(distance_m - ref) <= tol:
            return code
    return "OTHER"


def gender_from_category(category: str | None) -> str | None:
    """'Vet 40 - FEM' -> F, 'SEN M' -> M, 'M35' -> M, 'JunSen F' -> F, 'F17' -> F."""
    if not category:
        return None
    s = strip_accents(category).upper().strip()
    if re.search(r"\b(FEM|FEMININO|FEMININA|FEMALE|SENHORAS)\b", s):
        return "F"
    if re.search(r"\b(MASC|MASCULINO|MASCULINA|MALE|HOMENS)\b", s):
        return "M"
    m = re.search(r"(?:^|[\s\-_])([MF])\.?$", s) or re.match(r"^([MF])\d", s) or re.match(r"^([MF])[\s\-_]", s)
    return m.group(1) if m else None


def normalize_gender(value) -> str | None:
    s = strip_accents(str(value or "")).strip().upper()
    if s in {"M", "MASC", "MASCULINO", "MASCULINA", "MALE", "H", "HOMEM"}:
        return "M"
    if s in {"F", "FEM", "FEMININO", "FEMININA", "FEMALE", "MULHER"}:
        return "F"
    return None
