"""Testes de integração — só correm com TEST_DATABASE_URL definido (base de dados descartável!)."""
import os
from datetime import date
from pathlib import Path

import pytest

from ingest.models import RaceMeta, ResultRow

DSN = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not DSN, reason="TEST_DATABASE_URL não definido")
SCHEMA = Path(__file__).resolve().parents[2] / "db" / "schema.sql"


@pytest.fixture()
def conn():
    from ingest.db import connect
    c = connect(DSN)
    c.autocommit = True
    c.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public;")
    c.execute(SCHEMA.read_text())
    c.autocommit = False
    yield c
    c.close()


def meta(**kw):
    base = dict(series_name="Corrida Teste", event_name="Corrida Teste 2026", event_date=date(2026, 5, 1),
                race_name="10 km", distance_m=10000, platform="csv", homologation="fpa")
    base.update(kw)
    return RaceMeta(**base)


def test_import_and_best_marks(conn):
    from ingest.db import import_race
    rows = [ResultRow(name="Maria Exemplo", bib="1", gender="F", time_official_ms=2_200_000, time_chip_ms=2_190_000),
            ResultRow(name="MARIA EXEMPLO", bib="2", gender="F", time_official_ms=2_300_000)]
    s = import_race(conn, meta(), rows)
    # O mesmo nome normalizado + género -> o mesmo perfil
    assert s.inserted == 2 and s.athletes_created == 1

    # Reimportar é idempotente
    s2 = import_race(conn, meta(), rows)
    assert s2.inserted == 0 and s2.updated == 2

    # Prova não homologada: conta para 'overall' mas não para 'official'
    import_race(conn, meta(event_name="Corrida Rápida 2026", race_name="10 km", homologation="nao_homologada"),
                [ResultRow(name="Maria Exemplo", bib="9", gender="F", time_official_ms=2_000_000)])

    cur = conn.execute("""SELECT official_best_ms, overall_best_ms, race_count FROM athlete_best_mark
                          WHERE distance_class = '10K'""")
    assert cur.fetchone() == (2_190_000, 2_000_000, 3)


def test_hidden_athlete_not_linked(conn):
    from ingest.db import import_race
    import_race(conn, meta(), [ResultRow(name="Rui Privado", bib="5", gender="M", time_official_ms=2_400_000)])
    conn.execute("UPDATE athlete SET hidden = true WHERE name_norm = 'rui privado'")
    conn.commit()
    import_race(conn, meta(event_name="Outra 2026"), [ResultRow(name="Rui Privado", bib="5", gender="M",
                                                                   time_official_ms=2_350_000)])
    cur = conn.execute("SELECT count(*) FROM result WHERE name_raw = 'Rui Privado' AND athlete_id IS NULL")
    assert cur.fetchone()[0] == 1
