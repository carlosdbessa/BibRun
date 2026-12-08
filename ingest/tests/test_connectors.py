from dataclasses import asdict
from pathlib import Path

from ingest.connectors import csv_import, eventsport

FIX = Path(__file__).parent / "fixtures"


def test_eventsport_parse():
    rows = eventsport.parse((FIX / "eventsport_sample.txt").read_text(encoding="utf-8"))
    assert len(rows) == 3
    r = rows[0]
    assert r.name == "RUI EXEMPLO" and r.bib == "3022" and r.gender == "M"
    assert r.time_official_ms == parse(29, 54) and r.time_chip_ms == parse(29, 53)
    assert r.position == 1 and r.category == "Séniores" and r.club == "Clube Exemplo"
    assert rows[1].club is None  # string vazia -> None
    assert rows[2].status == "dnf" and rows[2].position is None


def test_eventsport_never_keeps_birthdate():
    rows = eventsport.parse((FIX / "eventsport_sample.txt").read_text(encoding="utf-8"))
    for r in rows:
        flat = str(asdict(r))
        assert "date" not in r.extra and "age" not in r.extra
        assert "01-01-2000" not in flat and "1990" not in flat


def test_eventsport_swap():
    rows = eventsport.parse((FIX / "eventsport_sample.txt").read_text(encoding="utf-8"), swap_times=True)
    assert rows[0].time_official_ms == parse(29, 53)


def test_csv_parse():
    text = "Posição;Dorsal;Nome;Género;Escalão;Clube;Tempo Oficial;Tempo Chip\n" \
           "1;10;Maria Exemplo;F;Sen F;Clube A;0:36:10;0:36:05\n" \
           "2;11;João Teste;Masculino;M40;;0:37:00;\n"
    rows = csv_import.parse(text)
    assert len(rows) == 2
    assert rows[0].gender == "F" and rows[0].time_chip_ms == parse(36, 5)
    assert rows[1].gender == "M" and rows[1].time_chip_ms is None and rows[1].club is None


def parse(m, s):
    return (m * 60 + s) * 1000
