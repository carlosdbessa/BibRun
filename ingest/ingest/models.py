"""Estruturas comuns a todos os conectores."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date


@dataclass
class RaceMeta:
    series_name: str
    event_name: str
    event_date: date
    race_name: str
    distance_m: int
    platform: str                      # código em source_platform
    city: str | None = None
    surface: str = "estrada"           # estrada | trail | pista | outro
    homologation: str = "desconhecido" # wa_label | fpa | nao_homologada | desconhecido
    homologation_url: str | None = None
    source_key: str | None = None
    source_url: str | None = None


@dataclass
class FetchResult:
    """O que um conector devolve: resultados + o que conseguiu saber sobre a prova.
    'hints' pode ter: event_name, event_date (date), city, race_name, distance_m.
    O que vier na linha de comandos tem prioridade sobre os hints."""
    rows: list["ResultRow"]
    hints: dict = field(default_factory=dict)
    source_url: str | None = None
    source_key: str | None = None
    requests: int = 0


@dataclass
class ResultRow:
    name: str
    bib: str | None = None
    gender: str | None = None
    category: str | None = None
    club: str | None = None
    country: str | None = None
    position: int | None = None
    position_gender: int | None = None
    position_category: int | None = None
    time_official_ms: int | None = None
    time_chip_ms: int | None = None
    status: str = "finisher"
    certificate_url: str | None = None
    source_ref: str | None = None
    extra: dict = field(default_factory=dict)
