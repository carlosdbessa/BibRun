-- BibRun — catálogo EventSport (<prova>.eventsport.run), recolhido a 2026-12-11.
-- Edições com resultados ligadas a partir de eventsport.pt; datas das páginas de cada evento.
-- Todas de 10 km, confirmados pelo tempo do vencedor (29:07–32:46). checkpoint_id = chegada ("Final").
INSERT INTO source_platform (code, name, website) VALUES ('eventsport', 'EventSport', 'https://eventsport.pt')
ON CONFLICT (code) DO NOTHING;

INSERT INTO race_catalog (platform, url, params, series_name, event_name, event_date, city, race_name, distance_m, active)
SELECT 'eventsport', v.url, v.params::jsonb, v.series_name, v.event_name, v.event_date::date, v.city, '10 km', 10000, true
FROM (VALUES
  ('https://69voltaparanhos.eventsport.run/',          '{"race_id": 1, "checkpoint_id": 2}', 'Volta a Paranhos',           '69ª Volta a Paranhos 2026',            '2026-12-08', 'Porto'),
  ('https://corridadouronavegavel.eventsport.run/',    '{"race_id": 1, "checkpoint_id": 3}', 'Corrida do Douro Navegável', '1ª Corrida do Douro Navegável 2026',   '2026-10-25', NULL),
  ('https://8corridadobombeiro.eventsport.run/',       '{"race_id": 1, "checkpoint_id": 3}', 'Corrida do Bombeiro',        '8ª Corrida do Bombeiro 2026',          '2026-10-18', 'Vila Nova de Gaia'),
  ('https://12corridadarepublica.eventsport.run/',     '{"race_id": 1, "checkpoint_id": 2}', 'Corrida da República',       '12ª Corrida da República 2026',        '2026-10-05', NULL),
  ('https://31corridadanau.eventsport.run/',           '{"race_id": 1, "checkpoint_id": 2}', 'Corrida da Nau',             '31ª Corrida da Nau 2026',              '2026-09-06', 'Vila do Conde'),
  ('https://11corridaportucale.eventsport.run/',       '{"race_id": 1, "checkpoint_id": 2}', 'Corrida Portucale',          '11ª Corrida Portucale 2026',           '2026-06-28', 'Porto'),
  ('https://12corridafernandaribeiro.eventsport.run/', '{"race_id": 1, "checkpoint_id": 3}', 'Corrida Fernanda Ribeiro',   '12ª Corrida Fernanda Ribeiro 2026',    '2026-05-10', NULL),
  ('https://9saosilvestregondomar.eventsport.run/',    '{"race_id": 1, "checkpoint_id": 3}', 'São Silvestre de Gondomar',  '9ª São Silvestre de Gondomar 2025',    '2025-12-13', 'Gondomar')
) AS v(url, params, series_name, event_name, event_date, city)
ON CONFLICT (platform, url, params) DO UPDATE SET
  series_name = EXCLUDED.series_name, event_name = EXCLUDED.event_name, event_date = EXCLUDED.event_date, city = EXCLUDED.city;

SELECT event_name, event_date, params FROM race_catalog WHERE platform = 'eventsport' ORDER BY event_date DESC;
