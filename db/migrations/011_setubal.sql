-- ChipRun — Alegro Meia Maratona de Setúbal: formulário público "Diplomas e Resultados" (ASP.NET) no site da prova.
INSERT INTO source_platform (code, name, website)
VALUES ('aspxgrid', 'Resultados no site da prova', 'https://www.alegromeiamaratonadesetubal.pt')
ON CONFLICT (code) DO NOTHING;

INSERT INTO race_catalog (platform, url, params, series_name, event_name, event_date, city, race_name, distance_m, active)
VALUES
  ('aspxgrid', 'https://www.alegromeiamaratonadesetubal.pt/results/forms/pt/classificacao_meia.aspx', '{}'::jsonb,
   'Alegro Meia Maratona de Setúbal', 'Alegro Meia Maratona de Setúbal 2026', '2026-04-19', 'Setúbal', 'Meia Maratona', 21097, true),
  ('aspxgrid', 'https://www.alegromeiamaratonadesetubal.pt/results/forms/pt/classificacao_corrida.aspx', '{}'::jsonb,
   'Alegro Meia Maratona de Setúbal', 'Alegro Meia Maratona de Setúbal 2026', '2026-04-19', 'Setúbal', '10 km', 10000, true)
ON CONFLICT (platform, url, params) DO UPDATE SET
  event_name = EXCLUDED.event_name, event_date = EXCLUDED.event_date, race_name = EXCLUDED.race_name,
  distance_m = EXCLUDED.distance_m, active = true;

SELECT platform, race_name, event_date FROM race_catalog WHERE platform = 'aspxgrid';
