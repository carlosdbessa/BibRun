# ChipRun — esboço v0.1

*O teu dorsal em todas as provas.*

Plataforma que junta os resultados das provas de corrida em Portugal num perfil por atleta, com as melhores
marcas por distância separadas entre provas **homologadas** e **não homologadas**.

```
bibrun/
├── db/
│   ├── schema.sql          # esquema Postgres (correr 1x)
│   ├── seed_demo.sh        # dados FICTÍCIOS para testar em local
│   └── demo/*.csv
├── ingest/                 # Python: conectores + importação
│   ├── ingest/connectors/eventsport.py
│   ├── ingest/connectors/csv_import.py
│   ├── ingest/db.py, normalize.py, cli.py
│   └── tests/
├── web/                    # Next.js 16 (App Router) — vai para o Vercel
└── .github/workflows/import-eventsport.yml
```

## 1. Base de dados (Supabase)

1. Cria um projeto grátis no Neon (ou Supabase) e copia o connection string (`...?sslmode=require`).
2. Aplica o esquema:
   ```bash
   psql "$DATABASE_URL" -f db/schema.sql
   ```
   Precisa das extensões `unaccent` e `pg_trgm` (ambos os serviços as têm).

## 2. Ingestão (no teu Mac)

```bash
cd ingest
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python -m pytest -q                       # testes unitários
export DATABASE_URL="postgres://..."
export CONTACT_EMAIL="o-teu-email"        # vai no User-Agent: as plataformas sabem quem pede

# Ver sem gravar
python -m ingest eventsport https://69voltaparanhos.eventsport.run \
  --race-id 1 --checkpoint-id 2 \
  --series "Volta a Paranhos" --event "69ª Volta a Paranhos" --date 2026-12-08 --city Porto \
  --race "Corrida 10 km" --distance 10000 --dry-run

# Gravar: o mesmo comando sem --dry-run
```

Importar um CSV (prova sem conector, PDF convertido, Excel da organização):
```bash
python -m ingest csv resultados.csv --series "..." --event "..." --date 2026-05-01 \
  --race "10 km" --distance 10000 --homologation fpa --source-url https://link-da-classificacao
```
Colunas aceites: `Nome` (obrigatória), `Dorsal`, `Género`, `Escalão`, `Clube`, `País`, `Posição`,
`Tempo Oficial`, `Tempo Chip`, `Certificado`. Separador `;` ou `,`.

Reimportar a mesma prova é seguro: atualiza em vez de duplicar.

**Testes de integração** (apagam a base de dados indicada; usa uma descartável):
```bash
TEST_DATABASE_URL="postgres://.../bibrun_test" python -m pytest -q
```

## 3. Site (Vercel)

Em local:
```bash
cd web
cp .env.example .env.local     # pôr DATABASE_URL
npm install && npm run dev     # http://localhost:3000
```

Dados de teste em local (fictícios): `DATABASE_URL=... ./db/seed_demo.sh`

Deploy:
1. Fazer push do repositório para o GitHub.
2. Em vercel.com → *Add New Project* → importar o repo → **Root Directory: `web`**.
3. Variáveis de ambiente: `DATABASE_URL` (Supabase **transaction pooler**, porta 6543), `NEXT_PUBLIC_CONTACT_EMAIL` e `SITE_PASSWORD` (protege o site com password até ao lançamento; apagar a variável e fazer redeploy para abrir ao público).
4. Deploy. (O plano Hobby é só para uso não comercial; passar a Pro se a plataforma gerar receita.)

## 4. Importar pelo GitHub (opcional)

O workflow `Importar prova EventSport` corre o importador no GitHub Actions, sem precisar do Mac.
Configurar o secret `DATABASE_URL` e a variable `CONTACT_EMAIL` no repositório e depois
*Actions → Importar prova EventSport → Run workflow*.

## Conectores disponíveis

| Plataforma | Comando | O que passar |
|---|---|---|
| EventSport | `eventsport` | URL `https://<prova>.eventsport.run` + `--race-id`/`--checkpoint-id` |
| Xistarca e outras (Timingsense/Sportmaniacs) | `timingsense` | URL da classificação (com o UUID) — `--listar` mostra as provas |
| SincTime | `sinctime` | URL `.../evento/<ID>/resultados-live` — `--listar` |
| WaitAStart | `waitastart` | URL `https://waitastart.com/resultados/<slug>/` — `--listar` |
| Runporto | `runporto` | URL `.../<edicao>/resultados/` |
| Recorde Pessoal | `recordepessoal` | URL `.../resultados?class=<ID>` |
| Qualquer outra | `csv` | ficheiro CSV |

Não implementados: **Lap2Go** (a API exige uma chave de cliente — pedir acesso à Lap2Go),
**StopAndGo** (bloqueia acesso automático — só com parceria) e **ACorrer** (classificações por
género/percurso só via interação Livewire — pedir exportação ou usar CSV).

Os dados da prova (nome, data, distância) são preenchidos automaticamente quando a plataforma os dá;
o que passares na linha de comandos tem prioridade. Começa sempre com `--dry-run`.
Todos os conectores esperam `--delay` segundos entre pedidos (por omissão 1 s).

Base de dados já criada antes destes conectores? Corre uma vez:
`psql "$DATABASE_URL" -f db/migrations/002_plataformas.sql`

## Regras que o código já cumpre

- **Sem datas de nascimento.** A API da EventSport devolve `date` (nascimento) e `age`; o conector
  descarta-os e há um teste que o garante.
- **1 pedido por prova**, com User-Agent identificado. Avisar as plataformas antes de importar.
- **Homologação por prova/edição** (`fpa`, `wa_label`, `nao_homologada`, `desconhecido`).
  A marca **oficial** só conta provas de estrada homologadas com resultado verificado ou confirmado.
- **Nível de confiança** por resultado: `verificado` (importado da cronometragem), `confirmado` (validado à mão),
  `declarado` (não conta para marcas).
- **Sem indexação:** `robots.txt`, meta `noindex` e cabeçalho `X-Robots-Tag` em todas as páginas.
- **RGPD:** `athlete.hidden = true` esconde o perfil, anonimiza o nome nas classificações e impede que novos
  resultados se liguem a ele.

## Por confirmar / próximos passos

- [ ] EventSport: confirmar qual campo é o tempo chip. Assumimos `time_official` = chip e `time` = pistola,
      porque nos dados observados `time_official <= time`. Usa `--swap-times` se uma prova vier ao contrário.
- [ ] EventSport: descobrir o endpoint que lista provas/checkpoints de um evento (hoje passa-se `race_id`/`checkpoint_id`).
- [ ] Conector Lap2Go (`api.lap2go.com/Evento-Resultados`) e Timingsense (Xistarca).
- [ ] Reclamar perfil (login), separar homónimos, adicionar prova em falta com link + certificado.
- [ ] Lista de provas homologadas da FPA.

## 4. Recordes nacionais

- Página pública: `/recordes` (masculinos/femininos, pista e estrada).
- Área de admin: `/admin/recordes`. Só entra quem tiver sessão com um email que esteja na variável
  `ADMIN_EMAILS` (no Vercel; vários emails separados por vírgulas). Para os outros, a página dá 404.
- Ao gravar um recorde novo para uma distância que já tem recorde, a marca anterior passa para o histórico
  (desmarcar "Recorde batido" quando for só uma correção).
- Tabelas: `db/migrations/010_recordes.sql` (cria `national_record` e `national_record_history` e carrega os
  dados do Recordz).
