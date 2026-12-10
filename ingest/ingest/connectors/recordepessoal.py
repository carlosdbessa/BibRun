"""Conector Recorde Pessoal (https://www.recordepessoal.pt/resultados?class=<ID>).

HTML gerado no servidor, tabela 'tablesaw', paginação ?pagina=N&paginacao=100.
Colunas observadas (dez/2026): Pos | Atleta (nome + escalão "1-SEN M") | Equipa | Tempo.
Não há dorsal nem género: o género sai do escalão ("SEN M", "F40", ...), a posição no escalão
do prefixo "1-". Só há um tempo (oficial).
"""
from __future__ import annotations

import re
from urllib.parse import parse_qs, urlencode, urlsplit

from bs4 import BeautifulSoup

from ..http import PoliteClient
from ..models import FetchResult, ResultRow
from ..normalize import display_name, gender_from_category, parse_time_ms

URL = "https://www.recordepessoal.pt/resultados"
PAGE_SIZE = 100


def class_id(value: str) -> str:
    q = parse_qs(urlsplit(value).query)
    if "class" in q:
        return q["class"][0]
    if value.strip().isdigit():
        return value.strip()
    raise ValueError("URL esperado: https://www.recordepessoal.pt/resultados?class=<ID>")


def _int(s):
    s = (s or "").strip().rstrip(".º")
    return int(s) if s.isdigit() and int(s) > 0 else None


def parse_page(html: str) -> list[ResultRow]:
    soup = BeautifulSoup(html, "html.parser")
    table = soup.select_one("table.tablesaw") or soup.find("table")
    rows: list[ResultRow] = []
    if table is None:
        return rows
    for tr in table.find_all("tr"):
        tds = tr.find_all("td")
        if len(tds) < 4:
            continue
        pos_txt = tds[0].get_text(" ", strip=True)
        nome = tds[1].select_one(".nome")
        spans = nome.find_all("span") if nome else []
        name_span = next((s for s in spans if "escalao" not in (s.get("class") or [])), None)
        esc_span = next((s for s in spans if "escalao" in (s.get("class") or [])), None)
        name = (name_span.get_text(" ", strip=True) if name_span else tds[1].get_text(" ", strip=True)).strip()
        if not name:
            continue
        esc = esc_span.get_text(" ", strip=True) if esc_span else ""
        m = re.match(r"^\s*(\d+)\s*-\s*(.+)$", esc)
        pos_cat, cat = (int(m.group(1)), m.group(2).strip()) if m else (None, esc.strip() or None)
        gun = parse_time_ms(tds[3].get_text(" ", strip=True))
        status = "finisher" if gun else ("dsq" if re.search(r"DSQ|DESC", pos_txt, re.I) else "dnf")
        rows.append(ResultRow(
            name=name, gender=gender_from_category(cat), category=cat,
            club=tds[2].get_text(" ", strip=True) or None,
            position=_int(pos_txt) if status == "finisher" else None,
            position_category=pos_cat if status == "finisher" else None,
            time_official_ms=gun if status == "finisher" else None,
            status=status,
        ))
    return rows


def parse_title(html: str) -> dict:
    """'RESULTADOS 50ª MEIA MARATONA ...' e 'CLASSIFICAÇÃO GERAL 21KM' -> hints."""
    text = BeautifulSoup(html, "html.parser").get_text("\n", strip=True)
    hints = {}
    m = re.search(r"^RESULTADOS\s+(.+)$", text, re.M)
    if m:
        hints["event_name"] = display_name(m.group(1).strip())
    m = re.search(r"^CLASSIFICA[ÇC][ÃA]O\s+GERAL\s+(.+)$", text, re.M)
    if m:
        hints["race_name"] = m.group(1).strip()
    return hints


def fetch(url: str, delay: float = 1.0, max_pages: int = 200, name: str | None = None) -> FetchResult:
    """name: usa a caixa de pesquisa do site (?pesquisa=...) para pedir só esse atleta."""
    cid = class_id(url)
    rows: list[ResultRow] = []
    hints: dict = {}
    seen = set()
    with PoliteClient(delay=delay) as c:
        for page in range(1, max_pages + 1):
            q = {"class": cid, "pagina": page, "paginacao": PAGE_SIZE}
            if name:
                q["pesquisa"] = name
            html = c.get(URL + "?" + urlencode(q)).text
            if page == 1:
                hints = parse_title(html)
            got = parse_page(html)
            key = tuple((r.name, r.time_official_ms) for r in got)
            if not got or key in seen:  # página vazia ou repetida = fim
                break
            seen.add(key)
            rows.extend(got)
            if len(got) < PAGE_SIZE:
                break
        n = c.requests
    return FetchResult(rows=rows, hints=hints, source_url=f"{URL}?class={cid}", source_key=cid, requests=n)
