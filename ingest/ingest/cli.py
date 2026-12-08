"""Linha de comandos.

Exemplos:
  # EventSport (1 pedido por prova)
  python -m ingest eventsport https://69voltaparanhos.eventsport.run \
      --race-id 1 --checkpoint-id 2 \
      --series "Volta a Paranhos" --event "69ª Volta a Paranhos" --date 2026-12-08 --city Porto \
      --race "Corrida 10 km" --distance 10000

  # CSV manual
  python -m ingest csv resultados.csv --series "Corrida X" --event "Corrida X 2026" \
      --date 2026-05-01 --race "10 km" --distance 10000 --source-url https://...

  --dry-run mostra o que seria importado sem tocar na base de dados.
"""
from __future__ import annotations

import argparse
from datetime import date

from .connectors import csv_import, eventsport
from .models import RaceMeta
from .normalize import classify_distance, format_ms


def _common(p: argparse.ArgumentParser) -> None:
    p.add_argument("--series", required=True, help="Nome da prova ao longo dos anos")
    p.add_argument("--event", required=True, help="Nome da edição")
    p.add_argument("--date", required=True, type=date.fromisoformat, help="AAAA-MM-DD")
    p.add_argument("--city")
    p.add_argument("--race", required=True, help="Nome da prova dentro da edição (ex.: 'Corrida 10 km')")
    p.add_argument("--distance", required=True, type=int, help="Distância em metros")
    p.add_argument("--surface", default="estrada", choices=["estrada", "trail", "pista", "outro"])
    p.add_argument("--homologation", default="desconhecido",
                   choices=["wa_label", "fpa", "nao_homologada", "desconhecido"])
    p.add_argument("--homologation-url")
    p.add_argument("--source-url")
    p.add_argument("--dry-run", action="store_true")


def _meta(a, platform: str, source_key: str | None, source_url: str | None) -> RaceMeta:
    return RaceMeta(
        series_name=a.series, event_name=a.event, event_date=a.date, race_name=a.race,
        distance_m=a.distance, platform=platform, city=a.city, surface=a.surface,
        homologation=a.homologation, homologation_url=a.homologation_url,
        source_key=source_key, source_url=a.source_url or source_url,
    )


def _report(meta: RaceMeta, rows) -> None:
    fin = [r for r in rows if r.status == "finisher"]
    print(f"{meta.event_name} — {meta.race_name} ({meta.distance_m} m, {classify_distance(meta.distance_m)})")
    print(f"  {len(rows)} registos, {len(fin)} classificados")
    for r in sorted(fin, key=lambda r: r.position or 10**9)[:5]:
        print(f"  {r.position or '-':>4}  {r.bib or '':>6}  {r.name:<35} {r.gender or '?'}  "
              f"oficial {format_ms(r.time_official_ms)}  chip {format_ms(r.time_chip_ms)}")


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(prog="ingest", description="Importa resultados de provas")
    sub = ap.add_subparsers(dest="cmd", required=True)

    es = sub.add_parser("eventsport", help="Importar de <prova>.eventsport.run")
    es.add_argument("base_url")
    es.add_argument("--race-id", type=int, default=1)
    es.add_argument("--checkpoint-id", type=int, default=2, help="Ponto de chegada (normalmente o maior)")
    es.add_argument("--swap-times", action="store_true", help="Trocar oficial/chip se vierem ao contrário")
    _common(es)

    cs = sub.add_parser("csv", help="Importar ficheiro CSV")
    cs.add_argument("path")
    cs.add_argument("--trust", default="confirmado", choices=["verificado", "confirmado", "declarado"])
    _common(cs)

    a = ap.parse_args(argv)

    if a.cmd == "eventsport":
        rows, url = eventsport.fetch(a.base_url, a.race_id, a.checkpoint_id, a.swap_times)
        meta = _meta(a, "eventsport", f"race_id={a.race_id}&checkpoint_id={a.checkpoint_id}", a.base_url)
        trust = "verificado"
    else:
        rows = csv_import.load(a.path)
        meta = _meta(a, "csv", None, None)
        trust = a.trust

    _report(meta, rows)
    if a.dry_run:
        print("  (dry-run: nada gravado)")
        return

    from .db import connect, import_race
    with connect() as conn:
        s = import_race(conn, meta, rows, trust=trust)
    print(f"  race_id={s.race_id}: {s.inserted} novos, {s.updated} atualizados, "
          f"{s.athletes_created} atletas criados, {s.skipped} ignorados")


if __name__ == "__main__":
    main()
