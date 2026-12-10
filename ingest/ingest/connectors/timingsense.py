"""Conector Timingsense / Sportmaniacs (usado pela Xistarca e por muitas provas em Espanha).

Ficheiros públicos que o widget de classificações da própria página carrega (dez/2026):
  Lista de provas:   https://rankings-api.timingsense.cloud/api/competition/<ID>/rankings
  Dados do evento:   https://api-aws.sportmaniacs.com/api/races/<ID>?depth=1   (nome, data, cidade)
  Participantes:     https://rankings-storage.timingsense.cloud/prod/competitions/<ID>/<PROVA>/participants.json

<ID> é o UUID que aparece no URL da classificação, ex.:
  https://xistarca.pt/eventos/corrida-cidade-de-alverca-2026/#/ranking/80c4972d-e4c3-4e48-a9e7-ebd22ce24c55/10Km/...
                                                                     ^^^^^^^^ ID ^^^^^^^^                 ^PROVA^

Tempos em milissegundos: rankings[<PROVA>].time = oficial (pistola), .net = chip.
PRIVACIDADE: participants.json traz 'birthdate', 'locations' e chips. Nada disso é lido nem guardado.
Atletas 'notstarted' não entram (não fazem parte da classificação).
"""
from __future__ import annotations

import re
from datetime import date

from ..http import PoliteClient
from ..models import FetchResult, ResultRow
from ..normalize import normalize_gender

API = "https://rankings-api.timingsense.cloud/api/competition/{id}/rankings"
SM = "https://api-aws.sportmaniacs.com/api/races/{id}?depth=1"
STORAGE = "https://rankings-storage.timingsense.cloud/prod/competitions/{id}/{race}/participants.json"

_UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", re.I)
_STATUS = {"finished": "finisher", "retired": "dnf", "disqualified": "dsq"}


def competition_id(value: str) -> str:
    m = _UUID.search(value)
    if not m:
        raise ValueError("Não encontrei o ID (UUID) da competição Timingsense")
    return m.group(0).lower()


def parse_races(payload: dict) -> list[dict]:
    """Provas individuais da competição: [{'race': '10Km', 'distance_m': 10000}, ...]"""
    seen, out = set(), []
    for r in payload.get("data", []):
        if r.get("family") != "individual" or r.get("entity-type") != "participant":
            continue
        if r.get("split") != r.get("event"):  # ranking final, não um ponto intermédio
            continue
        ev = r.get("event")
        if ev and ev not in seen:
            seen.add(ev)
            out.append({"race": ev, "distance_m": int(r.get("distance") or 0) or None})
    return out


def parse_event_info(payload: dict) -> dict:
    d = payload.get("data") or {}
    hints = {}
    if d.get("name"):
        hints["event_name"] = d["name"].strip()
    if d.get("date"):
        try:
            hints["event_date"] = date.fromisoformat(d["date"][:10])
        except ValueError:
            pass
    if d.get("city"):
        hints["city"] = d["city"].strip()
    return hints


def _int(v):
    try:
        n = int(v)
        return n if n > 0 else None
    except (TypeError, ValueError):
        return None


def parse_participants(payload: list, race: str) -> list[ResultRow]:
    rows = []
    for p in payload:
        status = _STATUS.get(p.get("status"))
        if status is None:  # notstarted, quarantine, discarded, ...
            continue
        rk = (p.get("rankings") or {}).get(race)
        if rk is None and p.get("rankings"):
            rk = next(iter(p["rankings"].values()))
        rk = rk or {}
        gun = _int(rk.get("time"))
        chip = _int(rk.get("net"))
        if status == "finisher" and not (gun or chip):
            status = "dnf"
        name = (p.get("fullName") or p.get("name") or "").strip()
        if not name:
            continue
        rows.append(ResultRow(
            name=name,
            bib=str(p["dorsal"]) if p.get("dorsal") not in (None, "") else None,
            gender=normalize_gender(p.get("gender")),
            category=(p.get("category") or "").strip() or None,
            club=(p.get("team") or "").strip() or None,
            position=_int(rk.get("pos")) if status == "finisher" else None,
            position_gender=_int(rk.get("posGen")) if status == "finisher" else None,
            position_category=_int(rk.get("posCat")) if status == "finisher" else None,
            time_official_ms=gun if status == "finisher" else None,
            time_chip_ms=chip if status == "finisher" else None,
            status=status,
            source_ref=str(p.get("id")) if p.get("id") is not None else None,
        ))
    return rows


def list_races(comp: str, delay: float = 1.0) -> tuple[dict, list[dict]]:
    with PoliteClient(delay=delay) as c:
        info = parse_event_info(c.get_json(SM.format(id=comp)))
        races = parse_races(c.get_json(API.format(id=comp)))
    return info, races


def fetch(comp_or_url: str, race: str | None = None, delay: float = 1.0) -> FetchResult:
    comp = competition_id(comp_or_url)
    with PoliteClient(delay=delay) as c:
        hints = parse_event_info(c.get_json(SM.format(id=comp)))
        races = parse_races(c.get_json(API.format(id=comp)))
        if race is None:
            if len(races) != 1:
                names = ", ".join(r["race"] for r in races)
                raise SystemExit(f"Esta competição tem várias provas ({names}). Indica uma com --prova.")
            race = races[0]["race"]
        info = next((r for r in races if r["race"] == race), None)
        if info and info.get("distance_m"):
            hints["distance_m"] = info["distance_m"]
        hints["race_name"] = race
        rows = parse_participants(c.get_json(STORAGE.format(id=comp, race=race)), race)
        n = c.requests
    src = comp_or_url if comp_or_url.startswith("http") else None
    return FetchResult(rows=rows, hints=hints, source_url=src, source_key=f"{comp}/{race}", requests=n)
