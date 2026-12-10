-- BibRun — catálogo de provas para a pesquisa a pedido (modelo B).
-- Só metadados de provas (nada sobre atletas). A pesquisa por nome é feita no momento,
-- na plataforma, e só o que o atleta confirmar ("isto sou eu") é guardado em result.

CREATE TABLE IF NOT EXISTS race_catalog (
    id              SERIAL PRIMARY KEY,
    platform        TEXT NOT NULL REFERENCES source_platform(code),
    url             TEXT NOT NULL,                 -- página pública da classificação
    params          JSONB NOT NULL DEFAULT '{}',   -- ex.: {"race": "347"} / {"race_id": 1, "checkpoint_id": 2}
    series_name     TEXT,
    event_name      TEXT NOT NULL,
    event_date      DATE,                          -- NULL = por confirmar (a prova não entra na pesquisa)
    city            TEXT,
    race_name       TEXT NOT NULL,
    distance_m      INT NOT NULL CHECK (distance_m > 0),
    surface         surface NOT NULL DEFAULT 'estrada',
    homologation    homologation NOT NULL DEFAULT 'desconhecido',
    active          BOOLEAN NOT NULL DEFAULT true,
    added_by        TEXT NOT NULL DEFAULT 'admin', -- 'admin' | 'atleta' (link colado)
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (platform, url, params)
);
CREATE INDEX IF NOT EXISTS race_catalog_date ON race_catalog (event_date DESC) WHERE active;
ALTER TABLE race_catalog ENABLE ROW LEVEL SECURITY;

-- Plataforma do site da Maratona do Porto (mesmo software da Runporto)
INSERT INTO source_platform (code, name, website) VALUES
    ('maratonadoporto', 'Maratona do Porto (Runporto)', 'https://www.maratonadoporto.com')
ON CONFLICT (code) DO NOTHING;

-- Maratona do Porto: páginas de resultados verificadas (dez/2026). Datas só onde confirmadas;
-- as restantes ficam inativas até se confirmar a data.
INSERT INTO race_catalog (platform, url, params, series_name, event_name, event_date, city, race_name, distance_m, active)
SELECT 'maratonadoporto', 'https://www.maratonadoporto.com/pt/resultados-' || y || '/', jsonb_build_object('race', r),
       'Maratona do Porto', 'EDP Maratona do Porto ' || y, d, 'Porto', 'Maratona', 42195, d IS NOT NULL
FROM (VALUES
    (2011, '31', NULL::date), (2012, '157', NULL), (2013, '161', NULL), (2014, '160', NULL), (2015, '163', NULL),
    (2016, '207', NULL), (2017, '257', NULL), (2018, '303', DATE '2018-11-04'), (2019, '347', DATE '2019-11-03'),
    (2021, '390', NULL), (2022, '441', NULL), (2023, '477', NULL), (2024, '510', NULL), (2025, '552', NULL)
) AS v(y, r, d)
ON CONFLICT (platform, url, params) DO NOTHING;

INSERT INTO race_catalog (platform, url, params, series_name, event_name, event_date, city, race_name, distance_m)
VALUES ('maratonadoporto', 'https://www.maratonadoporto.com/pt/resultados-provisorios2026/', '{"race": "597"}',
        'Maratona do Porto', 'EDP Maratona do Porto 2026', DATE '2026-11-08', 'Porto', 'Maratona', 42195)
ON CONFLICT (platform, url, params) DO NOTHING;

-- As 3 maratonas já importadas para o Carlos passam a usar esta plataforma
UPDATE event SET platform_id = (SELECT id FROM source_platform WHERE code = 'maratonadoporto')
WHERE slug LIKE 'maratona-do-porto-%' AND source_url LIKE 'https://www.maratonadoporto.com/%';
