"""Conector EventSport (https://<prova>.eventsport.run).

Endpoint observado (dez/2026):
    GET https://<prova>.eventsport.run/default/app/rankinglist
        ?race_id=<n>&checkpoint_id=<n>&full_category=&category_id=0&gender_id=0&option=

Resposta: array JSON (por vezes precedido de lixo, ex. "1 0"), um objeto por atleta com:
    dorsal, id, team, lang, date, name, surname, type_id, gender, vip, country,
    time, time_official, cat, age, mnumpos, pos_cat, pos_gender

PRIVACIDADE: 'date' é a data de nascimento e 'age' a idade. NÃO são lidos nem guardados.

TEMPOS: nos dados observados 'time_official' é sempre <= 'time' (ex.: vencedor 29:53 vs 29:54;
outra atleta 36:16 vs 38:36). Como o tempo chip nunca é superior ao de pistola, assumimos:
    time          -> tempo oficial (pistola)
    time_official -> tempo chip (líquido)
Se uma prova vier ao contrário, usar swap_times=True. Confirmar com a EventSport.
"""
from __future__ import annotations

import json
import os
from urllib.parse import urlencode

import httpx

from ..models import ResultRow
from ..normalize import normalize_gender, parse_time_ms

# Campos que nunca saem deste módulo.
_DROPPED_FIELDS = {"date", "age", "lang", "vip", "type_id"}

USER_AGENT = (
    "ChipRun/0.1 (chiprun - agregador de resultados de corrida; contacto: "
    + os.environ.get("CONTACT_EMAIL", "definir CONTACT_EMAIL")
    + ")"
)


def ranking_url(base_url: str, race_id: int, checkpoint_id: int) -> str:
    base = base_url.rstrip("/")
    qs = urlencode({
        "race_id": race_id, "checkpoint_id": checkpoint_id,
        "full_category": "", "category_id": 0, "gender_id": 0, "option": "",
    })
    return f"{base}/default/app/rankinglist?{qs}"


def _extract_json_array(text: str) -> list:
    start = text.find("[")
    end = text.rfind("]")
    if start == -1 or end == -1 or end < start:
        raise ValueError("Resposta EventSport sem array JSON")
    data = json.loads(text[start:end + 1])
    if not isinstance(data, list):
        raise ValueError("Resposta EventSport não é uma lista")
    return data


def _int(v) -> int | None:
    try:
        n = int(v)
        return n if n > 0 else None
    except (TypeError, ValueError):
        return None


def _clean(v) -> str | None:
    if v is None:
        return None
    s = str(v).strip()
    return s or None


def parse(text: str, swap_times: bool = False) -> list[ResultRow]:
    rows: list[ResultRow] = []
    for rec in _extract_json_array(text):
        if not isinstance(rec, dict):
            continue
        name = " ".join(p for p in [_clean(rec.get("name")), _clean(rec.get("surname"))] if p)
        if not name:
            continue
        gun = parse_time_ms(rec.get("time"))
        chip = parse_time_ms(rec.get("time_official"))
        if swap_times:
            gun, chip = chip, gun
        status = "finisher" if (gun or chip) else "dnf"
        rows.append(ResultRow(
            name=name,
            bib=_clean(rec.get("dorsal")),
            gender=normalize_gender(rec.get("gender")),
            category=_clean(rec.get("cat")),
            club=_clean(rec.get("team")),
            country=_clean(rec.get("country")),
            position=_int(rec.get("mnumpos")),
            position_gender=_int(rec.get("pos_gender")),
            position_category=_int(rec.get("pos_cat")),
            time_official_ms=gun,
            time_chip_ms=chip,
            status=status,
            source_ref=_clean(rec.get("id")),
            # Guardamos chaves desconhecidas só para diagnóstico, nunca as pessoais.
            extra={k: v for k, v in rec.items() if k not in _DROPPED_FIELDS and k not in {
                "dorsal", "id", "team", "name", "surname", "gender", "country",
                "time", "time_official", "cat", "mnumpos", "pos_cat", "pos_gender"}},
        ))
    return rows


def fetch(base_url: str, race_id: int = 1, checkpoint_id: int = 2,
          swap_times: bool = False, timeout: float = 30.0) -> tuple[list[ResultRow], str]:
    """Faz UM pedido e devolve (resultados, url usado)."""
    url = ranking_url(base_url, race_id, checkpoint_id)
    with httpx.Client(headers={"User-Agent": USER_AGENT}, timeout=timeout, follow_redirects=True) as c:
        r = c.get(url)
        r.raise_for_status()
    return parse(r.text, swap_times=swap_times), url
