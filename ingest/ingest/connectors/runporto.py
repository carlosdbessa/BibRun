"""Conector Runporto (https://www.runporto.com/pt/eventos/<serie>/<edicao>/resultados/).

HTML gerado no servidor, tabela 'results-table', 20 linhas por página (?page=N).
Colunas observadas (dez/2026): Pos. | Escalão | Pos. Esc. | Dorsal | Nome | Sexo | Nac. | Clube/equipa | Tempo Oficial | (diploma)
O mapeamento é feito pelo texto do cabeçalho; se aparecer "Tempo Chip"/"Tempo Líquido" também é lido.
Cada atleta tem um diploma em /pt/diploma_pdf/<id>/ — guardado como certificate_url.
Provas com várias distâncias: o formulário de pesquisa tem o campo 'race'; passar --prova <id>.
"""
from __future__ import annotations

import re
from urllib.parse import urljoin, urlencode, urlsplit, urlunsplit

from bs4 import BeautifulSoup

from ..http import PoliteClient
from ..models import FetchResult, ResultRow
from ..normalize import gender_from_category, norm_name, normalize_gender, parse_time_ms

BASE = "https://www.runporto.com"


def results_url(value: str) -> str:
    parts = urlsplit(value)
    if "runporto.com" not in parts.netloc or "/resultados" not in parts.path:
        raise ValueError("URL esperado: https://www.runporto.com/pt/eventos/<serie>/<edicao>/resultados/")
    path = parts.path[: parts.path.index("/resultados") + len("/resultados")] + "/"
    return urlunsplit((parts.scheme or "https", parts.netloc, path, "", ""))


def _col(header: str) -> str | None:
    h = norm_name(header)
    if h in ("pos", "pos."):
        return "pos"
    if h.startswith("pos") and "esc" in h:
        return "pos_cat"
    if h.startswith("pos") and ("sex" in h or "gen" in h):
        return "pos_gender"
    if h.startswith("escal") or h.startswith("categ"):
        return "category"
    if h.startswith("dorsal"):
        return "bib"
    if h.startswith("nome") or h.startswith("atleta"):
        return "name"
    if h.startswith("sexo") or h.startswith("genero"):
        return "gender"
    if h.startswith("nac") or h.startswith("pais"):
        return "country"
    if h.startswith("clube") or h.startswith("equipa"):
        return "club"
    if "tempo" in h and ("chip" in h or "liquid" in h or "real" in h):
        return "chip"
    if "tempo" in h:
        return "gun"
    return None


def _int(s):
    s = (s or "").strip().rstrip(".º")
    return int(s) if s.isdigit() and int(s) > 0 else None


def parse_page(html: str) -> tuple[list[ResultRow], int]:
    """Devolve (linhas, última página indicada na paginação)."""
    soup = BeautifulSoup(html, "html.parser")
    table = soup.select_one("table.results-table") or soup.find("table")
    rows: list[ResultRow] = []
    if table is not None:
        head = table.find("thead") or table.find("tr")
        cols = [_col(th.get_text(" ", strip=True)) for th in head.find_all(["th", "td"])]
        body = table.find("tbody") or table
        for tr in body.find_all("tr"):
            tds = tr.find_all("td")
            if len(tds) < 3:
                continue
            rec, cert = {}, None
            for c, td in zip(cols, tds):
                if c:
                    rec[c] = td.get_text(" ", strip=True)
                a = td.find("a", href=re.compile(r"diploma_pdf"))
                if a:
                    cert = urljoin(BASE, a["href"])
            ref = None
            if "name" in cols:
                a = tds[cols.index("name")].find("a", href=True)
                ref = a["href"].strip("/").split("/")[-1] if a else None
            name = (rec.get("name") or "").strip()
            if not name:
                continue
            gun, chip = parse_time_ms(rec.get("gun")), parse_time_ms(rec.get("chip"))
            pos_txt = (rec.get("pos") or "").upper()
            status = "finisher" if (gun or chip) else ("dsq" if "DSQ" in pos_txt or "DESC" in pos_txt else "dnf")
            cat = rec.get("category") or None
            rows.append(ResultRow(
                name=name, bib=rec.get("bib") or None,
                gender=normalize_gender(rec.get("gender")) or gender_from_category(cat),
                category=cat, club=rec.get("club") or None, country=rec.get("country") or None,
                position=_int(rec.get("pos")) if status == "finisher" else None,
                position_gender=_int(rec.get("pos_gender")) if status == "finisher" else None,
                position_category=_int(rec.get("pos_cat")) if status == "finisher" else None,
                time_official_ms=gun if status == "finisher" else None,
                time_chip_ms=chip if status == "finisher" else None,
                status=status, certificate_url=cert, source_ref=ref,
            ))
    pages = [int(m.group(1)) for a in soup.find_all("a", href=True) if (m := re.search(r"[?&]page=(\d+)", a["href"]))]
    return rows, max(pages, default=1)


def parse_title(html: str) -> dict:
    soup = BeautifulSoup(html, "html.parser")
    h = soup.find(["h1", "h2"])
    return {"event_name": h.get_text(" ", strip=True)} if h and h.get_text(strip=True) else {}


def fetch(url: str, prova: str | None = None, delay: float = 1.0, name: str | None = None) -> FetchResult:
    """name: usa a pesquisa por nome do próprio site (?name=...), que devolve só esse atleta —
    1 pedido em vez de percorrer a classificação toda."""
    base = results_url(url)
    extra = {"race": prova} if prova else {}
    if name:
        extra["name"] = name
    with PoliteClient(delay=delay) as c:
        html = c.get(base + ("?" + urlencode(extra) if extra else "")).text
        rows, last = parse_page(html)
        for page in range(2, last + 1):
            more, last2 = parse_page(c.get(base + "?" + urlencode({**extra, "page": page})).text)
            if not more:
                break
            rows.extend(more)
            last = max(last, last2)
        n = c.requests
    return FetchResult(rows=rows, hints={}, source_url=base, source_key=f"{base}#{prova or ''}", requests=n)
