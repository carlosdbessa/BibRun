"""Importação CSV genérica — para provas sem conector (PDF convertido, Excel da organização, etc.).

Colunas aceites (cabeçalho, maiúsculas/minúsculas e acentos indiferentes):
    nome (obrigatória), dorsal, genero, escalao, clube, pais,
    posicao, posicao_genero, posicao_escalao, tempo_oficial, tempo_chip, certificado
Separador ';' ou ',' (detetado automaticamente).
"""
from __future__ import annotations

import csv
import io

from ..models import ResultRow
from ..normalize import normalize_gender, norm_name, parse_time_ms

_ALIASES = {
    "nome": "nome", "name": "nome", "atleta": "nome",
    "dorsal": "dorsal", "bib": "dorsal",
    "genero": "genero", "sexo": "genero", "gender": "genero",
    "escalao": "escalao", "categoria": "escalao", "category": "escalao",
    "clube": "clube", "equipa": "clube", "team": "clube",
    "pais": "pais", "nac": "pais", "country": "pais",
    "posicao": "posicao", "pos": "posicao", "classificacao": "posicao",
    "posicao genero": "posicao_genero", "posicao_genero": "posicao_genero",
    "posicao escalao": "posicao_escalao", "posicao_escalao": "posicao_escalao",
    "tempo oficial": "tempo_oficial", "tempo_oficial": "tempo_oficial", "tempo": "tempo_oficial",
    "tempo chip": "tempo_chip", "tempo_chip": "tempo_chip",
    "certificado": "certificado", "diploma": "certificado",
}


def _key(h: str) -> str | None:
    return _ALIASES.get(norm_name(h).replace("_", " ").strip()) or _ALIASES.get(norm_name(h))


def _int(v):
    try:
        return int(str(v).strip().rstrip("ºo."))
    except (TypeError, ValueError):
        return None


def parse(text: str) -> list[ResultRow]:
    sample = text[:4096]
    delim = ";" if sample.count(";") > sample.count(",") else ","
    reader = csv.reader(io.StringIO(text), delimiter=delim)
    header = next(reader, None)
    if not header:
        return []
    cols = [_key(h) for h in header]
    if "nome" not in cols:
        raise ValueError("CSV sem coluna 'nome'")
    rows = []
    for raw in reader:
        rec = {c: (v.strip() if v else None) for c, v in zip(cols, raw) if c}
        if not rec.get("nome"):
            continue
        gun = parse_time_ms(rec.get("tempo_oficial"))
        chip = parse_time_ms(rec.get("tempo_chip"))
        rows.append(ResultRow(
            name=rec["nome"],
            bib=rec.get("dorsal"),
            gender=normalize_gender(rec.get("genero")),
            category=rec.get("escalao"),
            club=rec.get("clube"),
            country=rec.get("pais"),
            position=_int(rec.get("posicao")),
            position_gender=_int(rec.get("posicao_genero")),
            position_category=_int(rec.get("posicao_escalao")),
            time_official_ms=gun,
            time_chip_ms=chip,
            status="finisher" if (gun or chip) else "dnf",
            certificate_url=rec.get("certificado"),
        ))
    return rows


def load(path: str) -> list[ResultRow]:
    with open(path, encoding="utf-8-sig") as f:
        return parse(f.read())
