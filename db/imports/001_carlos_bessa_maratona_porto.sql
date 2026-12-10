-- BibRun — importação manual: Maratona do Porto (2018, 2019, 2026) de Carlos Bessa.
-- Fonte: classificações oficiais em maratonadoporto.com (pesquisa por nome; só esta linha foi lida).
-- Idempotente: pode correr-se mais do que uma vez.

BEGIN;

-- 0) Plataformas (migração 002, caso ainda não tenha corrido)
INSERT INTO source_platform (code, name, website) VALUES
    ('timingsense',    'Timingsense / Sportmaniacs', 'https://www.timingsense.com'),
    ('sinctime',       'SincTime',                   'https://www.sinctime.com'),
    ('waitastart',     'WaitAStart',                 'https://waitastart.com'),
    ('runporto',       'Runporto',                   'https://www.runporto.com'),
    ('recordepessoal', 'Recorde Pessoal',            'https://www.recordepessoal.pt')
ON CONFLICT (code) DO NOTHING;

-- 1) Remover os dados fictícios de demonstração (Corrida Demo A/B, Meia Maratona Demo)
DELETE FROM event WHERE series_id IN (SELECT id FROM series WHERE slug IN ('corrida-demo-a', 'corrida-demo-b', 'meia-demo'));
DELETE FROM series WHERE slug IN ('corrida-demo-a', 'corrida-demo-b', 'meia-demo');
DELETE FROM athlete a WHERE NOT EXISTS (SELECT 1 FROM result r WHERE r.athlete_id = a.id) AND NOT a.claimed;

-- 2) Atleta
INSERT INTO athlete (display_name, name_norm, gender, slug, claimed)
VALUES ('Carlos Bessa', 'carlos bessa', 'M', 'carlos-bessa', true)
ON CONFLICT (slug) DO UPDATE SET claimed = true;

-- 3) Série
INSERT INTO series (name, slug) VALUES ('Maratona do Porto', 'maratona-do-porto')
ON CONFLICT (slug) DO NOTHING;

-- 4) Edições, provas e resultados
WITH data(edicao, slug, dia, src, dorsal, pos, cat, pos_cat, clube, tempo_ms, ref, diploma) AS (VALUES
    ('EDP Maratona do Porto 2026', 'maratona-do-porto-2026-2026-11-08', DATE '2026-11-08',
     'https://www.maratonadoporto.com/pt/resultados-provisorios2026/', '546', 246, 'M20', 92, NULL::text,
     (3*3600 + 2*60 + 49) * 1000, '1691124', 'https://www.maratonadoporto.com/en/diploma_pdf/1691124/'),
    ('EDP Maratona do Porto 2019', 'maratona-do-porto-2019-2019-11-03', DATE '2019-11-03',
     'https://www.maratonadoporto.com/pt/resultados-2019/', '2067', 48, 'M20', 18, 'Isag',
     (2*3600 + 49*60 + 44) * 1000, '1185890', 'https://www.maratonadoporto.com/pt/diploma_pdf/1185890/'),
    ('EDP Maratona do Porto 2018', 'maratona-do-porto-2018-2018-11-04', DATE '2018-11-04',
     'https://www.maratonadoporto.com/pt/resultados-2018/', '341', 995, 'M20', 179, 'Isag',
     (3*3600 + 30*60 + 25) * 1000, '1093395', 'https://www.maratonadoporto.com/pt/diploma_pdf/1093395/')
),
ev AS (
    INSERT INTO event (series_id, name, slug, event_date, city, platform_id, source_url)
    SELECT (SELECT id FROM series WHERE slug = 'maratona-do-porto'), d.edicao, d.slug, d.dia, 'Porto',
           (SELECT id FROM source_platform WHERE code = 'runporto'), d.src
    FROM data d
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, source_url = EXCLUDED.source_url
    RETURNING id, slug
),
ra AS (
    INSERT INTO race (event_id, name, distance_m, distance_class, surface, homologation, source_url)
    SELECT ev.id, 'Maratona', 42195, 'MARATHON', 'estrada', 'desconhecido', d.src
    FROM ev JOIN data d ON d.slug = ev.slug
    ON CONFLICT (event_id, name) DO UPDATE SET source_url = EXCLUDED.source_url
    RETURNING id, event_id
)
INSERT INTO result (race_id, athlete_id, bib, name_raw, gender, category, club, country, position,
                    position_category, time_official_ms, status, trust, certificate_url, source_url, source_ref)
SELECT ra.id, (SELECT id FROM athlete WHERE slug = 'carlos-bessa'), d.dorsal, 'Carlos Bessa', 'M', d.cat, d.clube,
       'PT', d.pos, d.pos_cat, d.tempo_ms, 'finisher', 'verificado', d.diploma, d.src, d.ref
FROM ra JOIN ev ON ev.id = ra.event_id JOIN data d ON d.slug = ev.slug
ON CONFLICT (race_id, bib, name_raw) DO UPDATE SET
    position = EXCLUDED.position, position_category = EXCLUDED.position_category,
    time_official_ms = EXCLUDED.time_official_ms, certificate_url = EXCLUDED.certificate_url,
    source_url = EXCLUDED.source_url, athlete_id = EXCLUDED.athlete_id;

COMMIT;

-- Verificação
SELECT e.event_date, e.name, r.bib, r.position, r.category, r.position_category,
       to_char((r.time_official_ms || ' milliseconds')::interval, 'HH24:MI:SS') AS tempo
FROM result r JOIN race ra ON ra.id = r.race_id JOIN event e ON e.id = ra.event_id
WHERE r.athlete_id = (SELECT id FROM athlete WHERE slug = 'carlos-bessa')
ORDER BY e.event_date DESC;
