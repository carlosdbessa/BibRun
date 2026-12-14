-- ChipRun — Maratona e Meia Maratona de Valência: formulário público de pesquisa por apelido
-- (resultados.valenciaciudaddelrunning.com). O site só publica a edição mais recente.
INSERT INTO source_platform (code, name, website)
VALUES ('valencia', 'Valencia Ciudad del Running', 'https://www.valenciaciudaddelrunning.com')
ON CONFLICT (code) DO NOTHING;

INSERT INTO race_catalog (platform, url, params, series_name, event_name, event_date, city, race_name, distance_m, active)
VALUES
  ('valencia', 'https://resultados.valenciaciudaddelrunning.com/en/maraton-buscar.php?y=2026', '{}'::jsonb,
   'Maratona de Valência', 'Maratón Valencia Trinidad Alfonso Zurich 2026', '2026-12-06', 'Valência (Espanha)', 'Maratona', 42195, true),
  ('valencia', 'https://resultados.valenciaciudaddelrunning.com/en/medio-maraton-buscar.php?y=2026', '{}'::jsonb,
   'Meia Maratona de Valência', 'Medio Maratón Valencia Trinidad Alfonso Zurich 2026', '2026-10-25', 'Valência (Espanha)', 'Meia Maratona', 21097, true)
ON CONFLICT (platform, url, params) DO UPDATE SET
  event_name = EXCLUDED.event_name, event_date = EXCLUDED.event_date, city = EXCLUDED.city, active = true;

SELECT platform, event_name, event_date FROM race_catalog WHERE platform = 'valencia';
