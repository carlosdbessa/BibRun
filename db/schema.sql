-- ChipRun — esquema Postgres (v0.1)
-- Princípios:
--   * Só dados de classificação (nada de data de nascimento).
--   * Homologação por edição/prova, porque o percurso pode mudar de ano para ano.
--   * Cada resultado tem nível de confiança e link para a fonte oficial.

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Plataforma de origem (EventSport, Lap2Go, CSV manual, ...)
CREATE TABLE IF NOT EXISTS source_platform (
    id          SERIAL PRIMARY KEY,
    code        TEXT NOT NULL UNIQUE,          -- 'eventsport', 'lap2go', 'csv'
    name        TEXT NOT NULL,
    website     TEXT
);

-- Série: a prova ao longo dos anos (ex.: "Volta a Paranhos")
CREATE TABLE IF NOT EXISTS series (
    id          SERIAL PRIMARY KEY,
    name        TEXT NOT NULL,
    slug        TEXT NOT NULL UNIQUE
);

-- Edição: um evento numa data (ex.: "69ª Volta a Paranhos", 2026-12-08)
CREATE TABLE IF NOT EXISTS event (
    id              SERIAL PRIMARY KEY,
    series_id       INT REFERENCES series(id),
    name            TEXT NOT NULL,
    slug            TEXT NOT NULL UNIQUE,
    event_date      DATE NOT NULL,
    city            TEXT,
    platform_id     INT REFERENCES source_platform(id),
    source_url      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Classe de distância normalizada (para as melhores marcas)
DO $$ BEGIN
    CREATE TYPE distance_class AS ENUM ('5K','10K','15K','HALF','MARATHON','OTHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE surface AS ENUM ('estrada','trail','pista','outro');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE homologation AS ENUM ('wa_label','fpa','nao_homologada','desconhecido');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Prova dentro de uma edição (ex.: "Corrida 10 km")
CREATE TABLE IF NOT EXISTS race (
    id                  SERIAL PRIMARY KEY,
    event_id            INT NOT NULL REFERENCES event(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    distance_m          INT NOT NULL CHECK (distance_m > 0),
    distance_class      distance_class NOT NULL,
    surface             surface NOT NULL DEFAULT 'estrada',
    homologation        homologation NOT NULL DEFAULT 'desconhecido',
    homologation_url    TEXT,                  -- certificado de medição FPA / WA
    source_key          TEXT,                  -- id da prova na plataforma (ex.: 'race_id=1&checkpoint_id=2')
    source_url          TEXT,
    UNIQUE (event_id, name)
);

-- Atleta (perfil). No MVP é criado automaticamente por nome normalizado + género;
-- mais tarde o atleta reclama o perfil e resolve homónimos.
CREATE TABLE IF NOT EXISTS athlete (
    id              SERIAL PRIMARY KEY,
    display_name    TEXT NOT NULL,
    name_norm       TEXT NOT NULL,             -- minúsculas, sem acentos, espaços normalizados
    gender          CHAR(1) CHECK (gender IN ('M','F')),
    slug            TEXT NOT NULL UNIQUE,
    claimed         BOOLEAN NOT NULL DEFAULT false,
    hidden          BOOLEAN NOT NULL DEFAULT false,   -- pedido de remoção (RGPD)
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS athlete_name_trgm ON athlete USING gin (name_norm gin_trgm_ops);
CREATE INDEX IF NOT EXISTS athlete_name_gender ON athlete (name_norm, gender);

DO $$ BEGIN
    CREATE TYPE trust_level AS ENUM ('verificado','confirmado','declarado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE result_status AS ENUM ('finisher','dnf','dsq','dns');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS result (
    id                  BIGSERIAL PRIMARY KEY,
    race_id             INT NOT NULL REFERENCES race(id) ON DELETE CASCADE,
    athlete_id          INT REFERENCES athlete(id) ON DELETE SET NULL,
    bib                 TEXT,
    name_raw            TEXT NOT NULL,
    gender              CHAR(1) CHECK (gender IN ('M','F')),
    category            TEXT,                  -- escalão, tal como publicado
    club                TEXT,
    country             TEXT,
    position            INT,
    position_gender     INT,
    position_category   INT,
    time_official_ms    INT,                   -- tempo de pistola
    time_chip_ms        INT,                   -- tempo líquido (chip)
    status              result_status NOT NULL DEFAULT 'finisher',
    trust               trust_level NOT NULL DEFAULT 'verificado',
    certificate_url     TEXT,
    source_url          TEXT,
    source_ref          TEXT,                  -- id do registo na plataforma
    imported_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE NULLS NOT DISTINCT (race_id, bib, name_raw)
);
CREATE INDEX IF NOT EXISTS result_athlete ON result (athlete_id);
CREATE INDEX IF NOT EXISTS result_race ON result (race_id);

-- Tempo usado para marcas: chip se existir, senão oficial.
CREATE OR REPLACE VIEW result_effective AS
SELECT r.*,
       COALESCE(r.time_chip_ms, r.time_official_ms) AS time_ms
FROM result r;

-- Melhores marcas por atleta e distância.
--   official_best: só provas de estrada homologadas (FPA ou label WA) e resultados verificados/confirmados
--   overall_best:  qualquer prova de estrada com distância padrão
CREATE OR REPLACE VIEW athlete_best_mark AS
WITH ranked AS (
    SELECT re.athlete_id, ra.distance_class, re.time_ms, re.id AS result_id,
           (ra.homologation IN ('fpa','wa_label') AND re.trust IN ('verificado','confirmado')) AS is_official
    FROM result_effective re
    JOIN race ra ON ra.id = re.race_id
    WHERE re.athlete_id IS NOT NULL
      AND re.status = 'finisher'
      AND re.time_ms IS NOT NULL
      AND ra.surface = 'estrada'
      AND ra.distance_class <> 'OTHER'
)
SELECT athlete_id, distance_class,
       MIN(time_ms) FILTER (WHERE is_official) AS official_best_ms,
       MIN(time_ms)                            AS overall_best_ms,
       COUNT(*)                                AS race_count
FROM ranked
GROUP BY athlete_id, distance_class;

-- Pedidos de remoção (RGPD)
CREATE TABLE IF NOT EXISTS removal_request (
    id              SERIAL PRIMARY KEY,
    athlete_id      INT REFERENCES athlete(id) ON DELETE SET NULL,
    email           TEXT NOT NULL,
    message         TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    handled_at      TIMESTAMPTZ
);

INSERT INTO source_platform (code, name, website) VALUES
    ('eventsport', 'EventSport', 'https://www.eventsport.pt'),
    ('csv',        'Importação CSV', NULL),
    ('timingsense',    'Timingsense / Sportmaniacs', 'https://www.timingsense.com'),
    ('sinctime',       'SincTime',                   'https://www.sinctime.com'),
    ('waitastart',     'WaitAStart',                 'https://waitastart.com'),
    ('runporto',       'Runporto',                   'https://www.runporto.com'),
    ('recordepessoal', 'Recorde Pessoal',            'https://www.recordepessoal.pt')
ON CONFLICT (code) DO NOTHING;

-- Supabase expõe o schema public pela Data API (chave anon). Ativar RLS sem políticas
-- bloqueia esse acesso; o site e o importador ligam-se como 'postgres', que ignora RLS.
-- Em Neon ou Postgres normal isto é inofensivo.
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['source_platform','series','event','race','athlete','result','removal_request'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    END LOOP;
END $$;
-- As views também respeitam o RLS de quem consulta (senão ficariam expostas na Data API).
ALTER VIEW result_effective SET (security_invoker = true);
ALTER VIEW athlete_best_mark SET (security_invoker = true);
