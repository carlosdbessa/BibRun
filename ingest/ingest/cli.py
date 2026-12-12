"""Linha de comandos do importador ChipRun.

Plataformas:
  eventsport      https://<prova>.eventsport.run                         --race-id N --checkpoint-id N
  timingsense     URL/UUID da classificação Timingsense (Xistarca, ...)   [--prova 10Km] [--listar]
  sinctime        https://www.sinctime.com/evento/<ID>/resultados-live   [--prova "Corrida 10km"] [--listar]
  waitastart      https://waitastart.com/resultados/<slug>/              [--prova 21K] [--listar]
  runporto        https://www.runporto.com/pt/eventos/<serie>/<edicao>/resultados/  [--prova <race id>]
  recordepessoal  https://www.recordepessoal.pt/resultados?class=<ID>
  csv             ficheiro.csv

Os dados da prova (--series, --event, --date, --race, --distance) são opcionais quando a plataforma
os fornece; o que passares na linha de comandos tem sempre prioridade.

Exemplos:
  python -m ingest timingsense "https://xistarca.pt/eventos/x/#/ranking/80c4972d-e4c3-4e48-a9e7-ebd22ce24c55/10Km/ranking/individual" --listar
  python -m ingest timingsense 80c4972d-e4c3-4e48-a9e7-ebd22ce24c55 --prova 10Km --series "Corrida Cidade de Alverca" --dry-run
  python -m ingest runporto https://www.runporto.com/pt/eventos/meia-maratona-de-famalicao/meia-maratona-de-famalicao-2026/resultados/ \\
      --series "Meia Maratona de Famalicão" --event "Meia Maratona de Famalicão 2026" --date 2026-03-08 --race "Meia Maratona" --distance 21097 --dry-run
"""
from __future__ import annotations

import argparse
import sys
from datetime import date

from .connectors import csv_import, eventsport, recordepessoal, runporto, sinctime, timingsense, waitastart
from .models import FetchResult, RaceMeta
from .normalize import classify_distance, format_ms


def _common(p: argparse.ArgumentParser) -> None:
    p.add_argument("--series", help="Nome da prova ao longo dos anos (por omissão: nome da edição sem o ano)")
    p.add_argument("--event", help="Nome da edição")
    p.add_argument("--date", type=date.fromisoformat, help="AAAA-MM-DD")
    p.add_argument("--city")
    p.add_argument("--race", help="Nome da prova dentro da edição (ex.: 'Corrida 10 km')")
    p.add_argument("--distance", type=int, help="Distância em metros")
    p.add_argument("--surface", default="estrada", choices=["estrada", "trail", "pista", "outro"])
    p.add_argument("--homologation", default="desconhecido",
                   choices=["wa_label", "fpa", "nao_homologada", "desconhecido"])
    p.add_argument("--homologation-url")
    p.add_argument("--source-url", help="Página pública da classificação (aparece no perfil como 'Classificação ↗')")
    p.add_argument("--delay", type=float, default=1.0, help="Segundos entre pedidos (por omissão 1)")
    p.add_argument("--atleta", action="append", metavar="NOME",
                   help="Guardar só este atleta (pode repetir-se). Ex.: --atleta 'Carlos Bessa'")
    p.add_argument("--dorsal", help="Com --atleta: confirmar também pelo dorsal (útil com homónimos)")
    p.add_argument("--dry-run", action="store_true")


def filter_athletes(rows, names: list[str], bib: str | None = None):
    """Mantém só as linhas cujo nome contém todas as palavras de um dos nomes pedidos
    (sem acentos, sem maiúsculas): 'Carlos Bessa' apanha 'BESSA, Carlos' e 'Carlos M. Bessa'."""
    from .normalize import norm_name
    wanted = [set(norm_name(n).split()) for n in names if n.strip()]
    out = []
    for r in rows:
        tokens = set(norm_name(r.name).replace(",", " ").split())
        if any(w <= tokens for w in wanted) and (not bib or (r.bib or "").lstrip("0") == bib.lstrip("0")):
            out.append(r)
    return out


def _series_default(event_name: str) -> str:
    import re
    s = re.sub(r"\b(19|20)\d{2}\b", "", event_name)
    s = re.sub(r"^\s*\d+\s*[ªºa]?\s*(edi[cç][aã]o\s*)?", "", s, flags=re.I)
    return " ".join(s.split()) or event_name


def _meta(a, platform: str, res: FetchResult) -> RaceMeta:
    h = res.hints
    event = a.event or h.get("event_name")
    when = a.date or h.get("event_date")
    race = a.race or h.get("race_name")
    dist = a.distance or h.get("distance_m")
    missing = [n for n, v in (("--event", event), ("--date", when), ("--race", race), ("--distance", dist)) if not v]
    if missing:
        sys.exit(f"Faltam dados da prova que a plataforma não fornece: {', '.join(missing)}")
    return RaceMeta(
        series_name=a.series or _series_default(event), event_name=event, event_date=when, race_name=race,
        distance_m=dist, platform=platform, city=a.city or h.get("city"), surface=a.surface,
        homologation=a.homologation, homologation_url=a.homologation_url,
        source_key=res.source_key, source_url=a.source_url or res.source_url,
    )


def _report(meta: RaceMeta, res: FetchResult) -> None:
    rows = res.rows
    fin = [r for r in rows if r.status == "finisher"]
    g = {k: sum(1 for r in fin if r.gender == k) for k in ("M", "F")}
    print(f"{meta.event_name} ({meta.event_date}) — {meta.race_name} ({meta.distance_m} m, {classify_distance(meta.distance_m)})")
    print(f"  série: {meta.series_name} · cidade: {meta.city or '-'} · fonte: {meta.source_url or '-'}")
    print(f"  {len(rows)} registos, {len(fin)} classificados (M {g['M']}, F {g['F']}, sem género {len(fin) - g['M'] - g['F']})"
          f" · {res.requests} pedido(s) HTTP")
    for r in sorted(fin, key=lambda r: r.position or 10**9)[:5]:
        print(f"  {r.position or '-':>4}  {r.bib or '':>6}  {r.name[:35]:<35} {r.gender or '?'}  {r.category or '':<12}"
              f" oficial {format_ms(r.time_official_ms)}  chip {format_ms(r.time_chip_ms)}")


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(prog="ingest", description="Importa resultados de provas para o ChipRun")
    sub = ap.add_subparsers(dest="cmd", required=True)

    es = sub.add_parser("eventsport", help="<prova>.eventsport.run")
    es.add_argument("url")
    es.add_argument("--race-id", type=int, default=1)
    es.add_argument("--checkpoint-id", type=int, default=2, help="Ponto de chegada (normalmente o maior)")
    es.add_argument("--swap-times", action="store_true", help="Trocar oficial/chip se vierem ao contrário")
    _common(es)

    for name, helptext in (("timingsense", "Timingsense/Sportmaniacs (Xistarca, ...)"),
                           ("sinctime", "SincTime"), ("waitastart", "WaitAStart")):
        p = sub.add_parser(name, help=helptext)
        p.add_argument("url")
        p.add_argument("--prova", help="Qual das provas do evento (ver --listar)")
        p.add_argument("--listar", action="store_true", help="Só listar as provas do evento")
        _common(p)

    rp = sub.add_parser("runporto", help="Runporto")
    rp.add_argument("url")
    rp.add_argument("--prova", help="id 'race' da prova, quando o evento tem várias distâncias")
    _common(rp)

    rc = sub.add_parser("recordepessoal", help="Recorde Pessoal")
    rc.add_argument("url")
    _common(rc)

    cs = sub.add_parser("csv", help="Importar ficheiro CSV")
    cs.add_argument("path")
    cs.add_argument("--trust", default="confirmado", choices=["verificado", "confirmado", "declarado"])
    _common(cs)

    a = ap.parse_args(argv)
    trust = "verificado"

    if a.cmd == "eventsport":
        rows, url = eventsport.fetch(a.url, a.race_id, a.checkpoint_id, a.swap_times)
        res = FetchResult(rows=rows, source_url=a.url, source_key=f"race_id={a.race_id}&checkpoint_id={a.checkpoint_id}",
                          requests=1)
    elif a.cmd == "timingsense":
        if a.listar:
            info, races = timingsense.list_races(timingsense.competition_id(a.url), a.delay)
            print(info)
            for r in races:
                print(f"  --prova {r['race']!r:<20} {r['distance_m'] or '?'} m")
            return
        res = timingsense.fetch(a.url, a.prova, a.delay)
    elif a.cmd == "sinctime":
        if a.listar:
            from .http import PoliteClient
            with PoliteClient() as c:
                for n in sinctime.contests(c.get_json(sinctime.URL.format(id=sinctime.event_id(a.url)))):
                    print(f"  --prova {n!r}")
            return
        res = sinctime.fetch(a.url, a.prova, a.delay)
    elif a.cmd == "waitastart":
        if a.listar:
            from .http import PoliteClient
            with PoliteClient() as c:
                d = waitastart.first_page(waitastart.base_url(a.url), None, c)
            print(d.get("nome_evento"), d.get("hora_partida"))
            for p in d.get("provas_disponiveis") or []:
                print(f"  --prova {p!r}")
            return
        res = waitastart.fetch(a.url, a.prova, a.delay)
    elif a.cmd == "runporto":
        # Com um só --atleta, pedimos ao site só esse nome (pesquisa do próprio site)
        res = runporto.fetch(a.url, a.prova, a.delay, name=a.atleta[0] if a.atleta and len(a.atleta) == 1 else None)
    elif a.cmd == "recordepessoal":
        res = recordepessoal.fetch(a.url, a.delay, name=a.atleta[0] if a.atleta and len(a.atleta) == 1 else None)
    else:
        res = FetchResult(rows=csv_import.load(a.path))
        trust = a.trust

    if a.atleta:
        total = len(res.rows)
        res.rows = filter_athletes(res.rows, a.atleta, a.dorsal)
        print(f"Filtro --atleta: {len(res.rows)} de {total} registos guardados; os restantes foram descartados.")
        if not res.rows:
            sys.exit("Nenhum resultado com esse nome nesta prova. Confirma o nome tal como aparece na classificação.")
        if len(res.rows) > len(a.atleta) and not a.dorsal:
            print("  Atenção: há mais do que um registo com esse nome (homónimos?). Usa --dorsal para escolher.")
            for r in res.rows:
                print(f"    dorsal {r.bib or '-'}  {r.name}  {r.category or ''}  {format_ms(r.time_chip_ms or r.time_official_ms)}")
            if not a.dry_run:
                sys.exit("Não gravei nada. Repete com --dorsal <n>.")
    meta = _meta(a, a.cmd, res)
    _report(meta, res)
    if a.dry_run:
        print("  (dry-run: nada gravado)")
        return

    from .db import connect, import_race
    with connect() as conn:
        s = import_race(conn, meta, res.rows, trust=trust)
    print(f"  race_id={s.race_id}: {s.inserted} novos, {s.updated} atualizados, "
          f"{s.athletes_created} atletas criados, {s.skipped} ignorados")


if __name__ == "__main__":
    main()
