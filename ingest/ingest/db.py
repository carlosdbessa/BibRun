"""Escrita na base de dados Postgres."""
from __future__ import annotations

import os
from dataclasses import dataclass

import psycopg

from .models import RaceMeta, ResultRow
from .normalize import classify_distance, display_name, norm_name, slugify


def connect(dsn: str | None = None) -> psycopg.Connection:
    dsn = dsn or os.environ.get("DATABASE_URL")
    if not dsn:
        raise SystemExit("Definir DATABASE_URL (ex.: postgres://user:pass@host/db)")
    return psycopg.connect(dsn)


@dataclass
class ImportSummary:
    race_id: int
    inserted: int
    updated: int
    athletes_created: int
    skipped: int


def _platform_id(cur, code: str) -> int:
    cur.execute("SELECT id FROM source_platform WHERE code = %s", (code,))
    row = cur.fetchone()
    if not row:
        raise ValueError(f"Plataforma desconhecida: {code}")
    return row[0]


def _upsert_series(cur, name: str) -> int:
    slug = slugify(name)
    cur.execute(
        """INSERT INTO series (name, slug) VALUES (%s, %s)
           ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id""",
        (name, slug),
    )
    return cur.fetchone()[0]


def _upsert_event(cur, meta: RaceMeta, series_id: int, platform_id: int) -> int:
    slug = f"{slugify(meta.event_name)}-{meta.event_date.isoformat()}"
    cur.execute(
        """INSERT INTO event (series_id, name, slug, event_date, city, platform_id, source_url)
           VALUES (%s, %s, %s, %s, %s, %s, %s)
           ON CONFLICT (slug) DO UPDATE SET
               name = EXCLUDED.name, city = COALESCE(EXCLUDED.city, event.city),
               source_url = COALESCE(EXCLUDED.source_url, event.source_url)
           RETURNING id""",
        (series_id, meta.event_name, slug, meta.event_date, meta.city, platform_id, meta.source_url),
    )
    return cur.fetchone()[0]


def _upsert_race(cur, meta: RaceMeta, event_id: int) -> int:
    cur.execute(
        """INSERT INTO race (event_id, name, distance_m, distance_class, surface,
                             homologation, homologation_url, source_key, source_url)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
           ON CONFLICT (event_id, name) DO UPDATE SET
               distance_m = EXCLUDED.distance_m, distance_class = EXCLUDED.distance_class,
               surface = EXCLUDED.surface, homologation = EXCLUDED.homologation,
               homologation_url = COALESCE(EXCLUDED.homologation_url, race.homologation_url),
               source_key = EXCLUDED.source_key, source_url = EXCLUDED.source_url
           RETURNING id""",
        (event_id, meta.race_name, meta.distance_m, classify_distance(meta.distance_m),
         meta.surface, meta.homologation, meta.homologation_url, meta.source_key, meta.source_url),
    )
    return cur.fetchone()[0]


def _find_or_create_athlete(cur, name: str, gender: str | None) -> tuple[int, bool]:
    """MVP: um perfil por (nome normalizado, género). Homónimos resolvem-se quando o
    atleta reclamar o perfil. Perfis 'hidden' (pedido RGPD) não recebem novos resultados."""
    key = norm_name(name)
    cur.execute(
        """SELECT id, hidden FROM athlete
           WHERE name_norm = %s AND gender IS NOT DISTINCT FROM %s
           ORDER BY claimed DESC, id LIMIT 1""",
        (key, gender),
    )
    row = cur.fetchone()
    if row:
        return (None if row[1] else row[0]), False
    base = slugify(name) or "atleta"
    slug, n = base, 1
    while True:
        cur.execute("SELECT 1 FROM athlete WHERE slug = %s", (slug,))
        if not cur.fetchone():
            break
        n += 1
        slug = f"{base}-{n}"
    cur.execute(
        "INSERT INTO athlete (display_name, name_norm, gender, slug) VALUES (%s, %s, %s, %s) RETURNING id",
        (display_name(name), key, gender, slug),
    )
    return cur.fetchone()[0], True


def import_race(conn: psycopg.Connection, meta: RaceMeta, rows: list[ResultRow],
                trust: str = "verificado") -> ImportSummary:
    inserted = updated = created = skipped = 0
    with conn.transaction():
        cur = conn.cursor()
        platform_id = _platform_id(cur, meta.platform)
        series_id = _upsert_series(cur, meta.series_name)
        event_id = _upsert_event(cur, meta, series_id, platform_id)
        race_id = _upsert_race(cur, meta, event_id)
        for r in rows:
            if not r.name.strip():
                skipped += 1
                continue
            athlete_id, was_created = _find_or_create_athlete(cur, r.name, r.gender)
            created += int(was_created)
            cur.execute(
                """INSERT INTO result (race_id, athlete_id, bib, name_raw, gender, category, club, country,
                        position, position_gender, position_category, time_official_ms, time_chip_ms,
                        status, trust, certificate_url, source_url, source_ref)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                   ON CONFLICT (race_id, bib, name_raw) DO UPDATE SET
                        gender = EXCLUDED.gender, category = EXCLUDED.category, club = EXCLUDED.club,
                        country = EXCLUDED.country, position = EXCLUDED.position,
                        position_gender = EXCLUDED.position_gender,
                        position_category = EXCLUDED.position_category,
                        time_official_ms = EXCLUDED.time_official_ms, time_chip_ms = EXCLUDED.time_chip_ms,
                        status = EXCLUDED.status,
                        certificate_url = COALESCE(EXCLUDED.certificate_url, result.certificate_url),
                        imported_at = now()
                   RETURNING (xmax = 0) AS inserted""",
                (race_id, athlete_id, r.bib, r.name.strip(), r.gender, r.category, r.club, r.country,
                 r.position, r.position_gender, r.position_category, r.time_official_ms, r.time_chip_ms,
                 r.status, trust, r.certificate_url, meta.source_url, r.source_ref),
            )
            if cur.fetchone()[0]:
                inserted += 1
            else:
                updated += 1
    return ImportSummary(race_id, inserted, updated, created, skipped)
