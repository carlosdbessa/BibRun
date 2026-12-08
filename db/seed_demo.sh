#!/usr/bin/env bash
# Carrega dados FICTÍCIOS para testar o site em local. Não usar em produção.
# Uso: DATABASE_URL=postgres://... ./db/seed_demo.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DEMO=db/demo
cd ingest
python -m ingest csv "../$DEMO/demo_10k_a.csv" --series "Corrida Demo A" --event "Corrida Demo A 2026" \
  --date 2026-03-15 --city Porto --race "10 km" --distance 10000 --homologation fpa --trust verificado
python -m ingest csv "../$DEMO/demo_10k_b.csv" --series "Corrida Demo B" --event "Corrida Demo B 2026" \
  --date 2026-06-21 --city Braga --race "10 km" --distance 10000 --homologation nao_homologada --trust verificado
python -m ingest csv "../$DEMO/demo_meia.csv" --series "Meia Demo" --event "Meia Maratona Demo 2026" \
  --date 2026-10-04 --city Aveiro --race "Meia Maratona" --distance 21097 --homologation fpa --trust verificado
