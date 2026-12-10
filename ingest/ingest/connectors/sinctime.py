"""Conector SincTime (https://www.sinctime.com/evento/<ID>/resultados-live).

Endpoint público que a página de resultados usa (dez/2026):
    GET https://www.sinctime.com/api/live/results/<ID>

Formato "lista RaceResult": 'DataFields' diz o que é cada coluna e 'Data' agrupa as linhas
em níveis com chaves '#<n>_<rótulo>' (prova -> género -> ...). As colunas mudam de evento para
evento, por isso o mapeamento é feito pelo nome da expressão, não pela posição.
"""
from __future__ import annotations

import re

from ..http import PoliteClient
from ..models import FetchResult, ResultRow
from ..normalize import gender_from_category, normalize_gender, parse_time_ms

URL = "https://www.sinctime.com/api/live/results/{id}"

_KEY = re.compile(r"^#\d+_(.*)$")
_FLAG = re.compile(r"flags/([A-Za-z]{2,3})\.")
_STATUS_WORDS = {"DNF": "dnf", "DSQ": "dsq", "DQ": "dsq", "DNS": "dns", "DESC": "dsq", "DES": "dnf"}


def event_id(value: str) -> str:
    m = re.search(r"evento/(\d+)", value) or re.search(r"results/(\d+)", value) or re.fullmatch(r"\s*(\d+)\s*", value)
    if not m:
        raise ValueError("Não encontrei o ID do evento SincTime")
    return m.group(1)


def _label(key: str) -> str:
    m = _KEY.match(key)
    return (m.group(1) if m else key).strip()


def _column_map(fields: list[str]) -> dict[str, int]:
    """Nome lógico -> índice da coluna."""
    cols: dict[str, int] = {}

    def put(name, i):
        cols.setdefault(name, i)

    for i, raw in enumerate(fields):
        f = raw.upper()
        if f == "BIB" or f.endswith(".BIB"):
            put("bib", i)
        elif "OVERALLRANK" in f or f in ("RANK", "RANK1P", "AUTORANK"):
            put("pos", i)
        elif "GENDERRANK" in f or "SEXRANK" in f:
            put("pos_gender", i)
        elif "AGEGROUPRANK" in f or "AGERANK" in f:
            put("pos_cat", i)
        elif f in ("DISPLAYNAME", "FLNAME", "LFNAME", "NAME", "FULLNAME"):
            put("name", i)
        elif f in ("FIRSTNAME",):
            put("first", i)
        elif f in ("LASTNAME",):
            put("last", i)
        elif f.startswith("NATION"):
            put("country", i)
        elif f in ("CLUB", "TEAM", "CLUB.NAME"):
            put("club", i)
        elif f.startswith("AGEGROUP") or f in ("CATEGORY", "AGEGROUPNAME"):
            put("category", i)
        elif f in ("GENDER", "SEX", "GENDERMF"):
            put("gender", i)
        elif f.startswith("FINISH.") or f.startswith("FINAL.") or f in ("TIME", "FINISHTIME"):
            if any(k in f for k in ("CHIP", "NET")):
                put("chip", i)
            elif any(k in f for k in ("GUN", "TIME", "RESULT")) or f in ("FINISH.", "FINISHTIME"):
                put("gun", i)
    return cols


def _cell(row, cols, name):
    i = cols.get(name)
    if i is None or i >= len(row):
        return None
    v = row[i]
    return str(v).strip() if v not in (None, "") else None


def _rank(v):
    if v is None:
        return None, None
    s = v.strip().rstrip(".º")
    if s.isdigit():
        return int(s) or None, None
    for k, st in _STATUS_WORDS.items():
        if s.upper().startswith(k):
            return None, st
    return None, None


def _walk(node, path, out):
    if isinstance(node, dict):
        for k, v in node.items():
            _walk(v, path + [_label(k)], out)
    elif isinstance(node, list):
        if node and all(isinstance(x, list) and x and not isinstance(x[0], list) for x in node):
            for row in node:
                out.append((path, row))
        else:
            for x in node:
                _walk(x, path, out)


def contests(payload: dict) -> list[str]:
    return [_label(k) for k in (payload.get("Data") or {}).keys()]


def parse(payload: dict, contest: str | None = None) -> list[ResultRow]:
    cols = _column_map(payload.get("DataFields") or [])
    if "name" not in cols and not ("first" in cols or "last" in cols):
        raise ValueError(f"Lista sem coluna de nome: {payload.get('DataFields')}")
    pairs: list = []
    _walk(payload.get("Data") or {}, [], pairs)
    rows: list[ResultRow] = []
    for path, row in pairs:
        if contest and (not path or path[0].lower() != contest.lower()):
            continue
        name = _cell(row, cols, "name") or " ".join(p for p in (_cell(row, cols, "first"), _cell(row, cols, "last")) if p)
        if not name:
            continue
        pos, st1 = _rank(_cell(row, cols, "pos"))
        pg, st2 = _rank(_cell(row, cols, "pos_gender"))
        pc, _ = _rank(_cell(row, cols, "pos_cat"))
        gun = parse_time_ms(_cell(row, cols, "gun"))
        chip = parse_time_ms(_cell(row, cols, "chip"))
        status = st1 or st2 or ("finisher" if (gun or chip) else "dnf")
        if status == "dns":
            continue
        category = _cell(row, cols, "category")
        gender = normalize_gender(_cell(row, cols, "gender"))
        if not gender:
            for label in reversed(path):
                gender = normalize_gender(label)
                if gender:
                    break
        gender = gender or gender_from_category(category)
        flag = _cell(row, cols, "country")
        m = _FLAG.search(flag or "")
        rows.append(ResultRow(
            name=name, bib=_cell(row, cols, "bib"), gender=gender, category=category,
            club=_cell(row, cols, "club"), country=(m.group(1).upper() if m else (flag if flag and len(flag) <= 3 else None)),
            position=pos if status == "finisher" else None,
            position_gender=pg if status == "finisher" else None,
            position_category=pc if status == "finisher" else None,
            time_official_ms=gun if status == "finisher" else None,
            time_chip_ms=chip if status == "finisher" else None,
            status=status,
        ))
    return rows


def fetch(event: str, contest: str | None = None, delay: float = 1.0) -> FetchResult:
    eid = event_id(event)
    with PoliteClient(delay=delay) as c:
        payload = c.get_json(URL.format(id=eid))
        n = c.requests
    names = contests(payload)
    if contest is None and len(names) > 1:
        raise SystemExit(f"Este evento tem várias provas ({', '.join(names)}). Indica uma com --prova.")
    contest = contest or (names[0] if names else None)
    rows = parse(payload, contest)
    hints = {"race_name": contest} if contest else {}
    return FetchResult(rows=rows, hints=hints, source_key=f"{eid}/{contest or ''}",
                       source_url=f"https://www.sinctime.com/evento/{eid}/resultados-live", requests=n)
