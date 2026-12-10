"""Testes dos conectores com fixtures sintéticas que reproduzem a estrutura real observada (dez/2026)."""
import json
from dataclasses import asdict
from datetime import date
from pathlib import Path

import pytest

from ingest.connectors import recordepessoal, runporto, sinctime, timingsense, waitastart
from ingest.normalize import gender_from_category

FIX = Path(__file__).parent / "fixtures"


def j(name):
    return json.loads((FIX / name).read_text(encoding="utf-8"))


def ms(h, m, s):
    return ((h * 60 + m) * 60 + s) * 1000


# --- normalização -------------------------------------------------------------------------
@pytest.mark.parametrize("cat,g", [("Vet 40 - FEM", "F"), ("SENIOR - MASC", "M"), ("SEN M", "M"), ("M35", "M"),
                                   ("F17", "F"), ("JunSen F", "F"), ("Vet II M", "M"), ("M Sénior", "M"),
                                   ("Elite", None), ("", None), (None, None)])
def test_gender_from_category(cat, g):
    assert gender_from_category(cat) == g


# --- Timingsense --------------------------------------------------------------------------
def test_timingsense_ids_and_races():
    url = "https://xistarca.pt/eventos/x/#/ranking/80c4972d-e4c3-4e48-a9e7-ebd22ce24c55/10Km/ranking/individual"
    assert timingsense.competition_id(url) == "80c4972d-e4c3-4e48-a9e7-ebd22ce24c55"
    assert timingsense.parse_races(j("timingsense_rankings.json")) == [{"race": "10Km", "distance_m": 10000}]
    assert timingsense.parse_event_info(j("timingsense_event.json")) == {
        "event_name": "9ª Corrida Exemplo 2026", "event_date": date(2026, 11, 14), "city": "Lisboa"}


def test_timingsense_participants():
    rows = timingsense.parse_participants(j("timingsense_participants.json"), "10Km")
    assert [r.status for r in rows] == ["finisher", "finisher", "dnf", "dsq"]  # 'notstarted' fica de fora
    r = rows[0]
    assert (r.name, r.gender, r.bib, r.position, r.category) == ("Rui Exemplo", "M", "101", 1, "Vet II M")
    assert r.time_official_ms == 2025909 and r.time_chip_ms == 2025352
    assert rows[1].gender == "F" and rows[1].club is None
    assert rows[2].time_official_ms is None and rows[2].position is None
    for r in rows:  # nunca guardar data de nascimento / localidade
        flat = str(asdict(r))
        assert "1990-01-01" not in flat and "Lisboa" not in flat


# --- SincTime -----------------------------------------------------------------------------
def test_sinctime_parse():
    payload = j("sinctime_results.json")
    assert sinctime.contests(payload) == ["Corrida 10km", "Caminhada"]
    assert sinctime.event_id("https://www.sinctime.com/evento/546/resultados-live") == "546"
    rows = sinctime.parse(payload, "Corrida 10km")
    assert len(rows) == 3
    ana, rui, pedro = rows
    assert (ana.name, ana.gender, ana.bib, ana.position, ana.position_gender, ana.position_category) == \
        ("Ana Exemplo", "F", "453", 137, 9, 2)
    assert ana.time_official_ms == ms(0, 47, 32) and ana.country == "PT" and ana.category == "Vet 40 - FEM"
    assert rui.time_official_ms == ms(0, 31, 47) and rui.gender == "M"
    assert pedro.status == "dnf" and pedro.position is None and pedro.time_official_ms is None


def test_sinctime_uses_finish_not_start_or_split():
    rows = sinctime.parse(j("sinctime_results.json"), "Corrida 10km")
    assert all(r.time_official_ms is None or r.time_official_ms > ms(0, 30, 0) for r in rows)


# --- WaitAStart ---------------------------------------------------------------------------
def test_waitastart_parse():
    d0, d1 = j("waitastart_p0.json"), j("waitastart_p1.json")
    groups = {g["titulo"]: g["items"] for g in d0["grupos"]}
    groups["Geral Absoluta Masculina"] += d1["data"]["items"]
    rows = waitastart.parse_items(groups)
    fin = sorted([r for r in rows if r.status == "finisher"], key=lambda r: r.position)
    assert [r.name for r in fin] == ["Rui Exemplo", "Ana Exemplo", "Joao Teste"]  # geral por tempo
    assert [r.position_gender for r in fin] == [1, 1, 2]
    assert fin[0].time_official_ms == 4107168 and fin[0].time_chip_ms is None
    dnf = [r for r in rows if r.status == "dnf"]
    assert len(dnf) == 1 and dnf[0].position is None
    assert waitastart.base_url("https://waitastart.com/resultados/mm-leiria-2026/?x=1") == \
        "https://waitastart.com/resultados/mm-leiria-2026/"


# --- Runporto -----------------------------------------------------------------------------
def test_runporto_parse():
    rows, last = runporto.parse_page((FIX / "runporto_page1.html").read_text(encoding="utf-8"))
    assert last == 2 and len(rows) == 2
    r = rows[0]
    assert (r.name, r.bib, r.gender, r.category, r.position, r.position_category, r.country) == \
        ("Rui Exemplo", "5", "M", "M20", 1, 1, "KE")
    assert r.time_official_ms == ms(1, 1, 58)
    assert r.certificate_url == "https://www.runporto.com/pt/diploma_pdf/1685638/"
    assert r.source_ref == "1685638"
    assert rows[1].gender == "F" and rows[1].club is None
    assert runporto.results_url("https://www.runporto.com/pt/eventos/a/b/resultados/?page=3") == \
        "https://www.runporto.com/pt/eventos/a/b/resultados/"


# --- Recorde Pessoal ----------------------------------------------------------------------
def test_recordepessoal_parse():
    html = (FIX / "recordepessoal_page1.html").read_text(encoding="utf-8")
    rows = recordepessoal.parse_page(html)
    assert len(rows) == 2
    r = rows[0]
    assert (r.name, r.gender, r.category, r.position, r.position_category, r.club) == \
        ("RUI EXEMPLO", "M", "SEN M", 1, 1, "Clube A")
    assert r.time_official_ms == ms(1, 7, 19)
    assert rows[1].gender == "F" and rows[1].club is None
    assert recordepessoal.parse_title(html) == {"event_name": "50ª Meia Maratona de Exemplo", "race_name": "21KM"}
    assert recordepessoal.class_id("https://www.recordepessoal.pt/resultados?class=5273") == "5273"


# --- filtro --atleta ----------------------------------------------------------------------
def test_filter_athletes():
    from ingest.cli import filter_athletes
    from ingest.models import ResultRow
    rows = [ResultRow(name="CARLOS BESSA", bib="546"), ResultRow(name="Bessa, Carlos", bib="12"),
            ResultRow(name="Carlos Miguel Bessa", bib="0099"), ResultRow(name="Carlos Silva", bib="1"),
            ResultRow(name="Ana Bessa", bib="2")]
    assert [r.bib for r in filter_athletes(rows, ["Carlos Bessa"])] == ["546", "12", "0099"]
    assert [r.bib for r in filter_athletes(rows, ["Carlos Bessa"], bib="99")] == ["0099"]
    assert filter_athletes(rows, ["Zé Ninguém"]) == []
