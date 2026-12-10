"""Conector WaitAStart (páginas https://waitastart.com/resultados/<slug>/).

Endpoint público que a página "Resultados Live" usa (dez/2026):
    GET <base>/resultados_api.php?prova=<PROVA>&vista=geral&page=0
        -> provas_disponiveis, nome_evento, hora_partida e 'grupos' (ex.: Geral Absoluta Masculina/Feminina),
           cada um com os primeiros 20 atletas e o número de páginas.
    GET <base>/resultados_api.php?prova=<PROVA>&vista=geral&grupo=<TITULO>&page=<n>   (n = 1..pages-1)

Tempos em segundos (float). Posições não vêm nos itens: a posição de género é a ordem do grupo e a
geral/escalão são calculadas pelo tempo oficial.
Nota: as páginas /resultados/road-warriors-* são classificações de circuito, não de prova — não usar.
"""
from __future__ import annotations

import re
from datetime import date
from urllib.parse import urlencode

from ..http import PoliteClient
from ..models import FetchResult, ResultRow
from ..normalize import display_name, gender_from_category, normalize_gender, strip_accents

PAGE_SIZE = 20


def base_url(value: str) -> str:
    m = re.search(r"(https?://(?:www\.)?waitastart\.com/resultados/[^/?#]+)", value)
    if not m:
        raise ValueError("URL esperado: https://waitastart.com/resultados/<prova>/")
    return m.group(1) + "/"


def api_url(base: str, **params) -> str:
    return base + "resultados_api.php?" + urlencode(params)


def _status(item: dict) -> str | None:
    e = strip_accents(str(item.get("estado") or "")).upper()
    if item.get("dns_forcado") or e in {"DNS", "NAO PARTIU", "NAO_PARTIU", "INSCRITO"}:
        return None
    if "DSQ" in e or "DESCLASS" in e:
        return "dsq"
    if "DNF" in e or "DESIST" in e or "ABANDON" in e:
        return "dnf"
    if e == "CHEGOU" or item.get("tempo_prova") is not None:
        return "finisher"
    return None  # ainda em prova / sem tempo


def _sec_to_ms(v) -> int | None:
    try:
        f = float(v)
        return int(round(f * 1000)) if f > 0 else None
    except (TypeError, ValueError):
        return None


def parse_items(items_by_group: dict[str, list[dict]]) -> list[ResultRow]:
    rows: list[ResultRow] = []
    for group, items in items_by_group.items():
        g_from_group = "F" if re.search(r"femin", group, re.I) else ("M" if re.search(r"mascul", group, re.I) else None)
        pos_g = 0
        for it in items:
            status = _status(it)
            if status is None or it.get("is_team"):
                continue
            name = (it.get("nome") or "").strip()
            if not name:
                continue
            gun = _sec_to_ms(it.get("tempo_prova_gun") or it.get("tempo_prova"))
            chip = _sec_to_ms(it.get("tempo_prova_chip"))
            if status == "finisher" and not (gun or chip):
                status = "dnf"
            if status == "finisher":
                pos_g += 1
            cat = (it.get("categoria") or "").strip() or None
            rows.append(ResultRow(
                name=name, bib=str(it["dorsal"]) if it.get("dorsal") not in (None, "") else None,
                gender=normalize_gender(it.get("genero")) or g_from_group or gender_from_category(cat),
                category=cat, club=(it.get("clube") or "").strip() or None,
                country=(it.get("pais") or "").strip() or None,
                position_gender=pos_g if status == "finisher" else None,
                time_official_ms=gun if status == "finisher" else None,
                time_chip_ms=chip if status == "finisher" else None,
                status=status,
            ))
    # Posição geral e por escalão, pelo tempo oficial (o que a WaitAStart usa por omissão)
    fin = sorted((r for r in rows if r.status == "finisher"), key=lambda r: r.time_official_ms or r.time_chip_ms)
    per_cat: dict = {}
    for i, r in enumerate(fin, 1):
        r.position = i
        if r.category:
            per_cat[r.category] = per_cat.get(r.category, 0) + 1
            r.position_category = per_cat[r.category]
    return rows


def first_page(base: str, prova: str | None, client: PoliteClient) -> dict:
    params = {"vista": "geral", "page": 0}
    if prova:
        params = {"prova": prova, **params}
    return client.get_json(api_url(base, **params))


def fetch(url: str, prova: str | None = None, delay: float = 1.0) -> FetchResult:
    base = base_url(url)
    with PoliteClient(delay=delay) as c:
        d0 = first_page(base, prova, c)
        provas = d0.get("provas_disponiveis") or []
        if prova is None:
            if len(provas) > 1:
                raise SystemExit(f"Este evento tem várias provas ({', '.join(provas)}). Indica uma com --prova.")
            prova = d0.get("prova") or (provas[0] if provas else None)
        by_group: dict[str, list] = {}
        for g in d0.get("grupos") or []:
            title = g.get("titulo") or ""
            items = list(g.get("items") or [])
            for page in range(1, int(g.get("pages") or 1)):
                d = c.get_json(api_url(base, prova=prova, vista="geral", grupo=title, page=page))
                items.extend((d.get("data") or {}).get("items") or [])
            by_group[title] = items
        n = c.requests
    hints = {"race_name": prova}
    if d0.get("nome_evento"):
        hints["event_name"] = display_name(re.sub(r"\s*·.*$", "", d0["nome_evento"]).strip())
    if d0.get("hora_partida"):
        try:
            hints["event_date"] = date.fromisoformat(str(d0["hora_partida"])[:10])
        except ValueError:
            pass
    return FetchResult(rows=parse_items(by_group), hints=hints, source_url=base,
                       source_key=f"{base}#{prova}", requests=n)
