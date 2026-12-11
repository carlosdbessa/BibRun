-- BibRun — EventSport: edições anteriores (2023–2026), em <prova>.eventsport.net (e algumas em .run).
-- Encontradas por pesquisa na web; datas das páginas das provas, de eventsport.pt e de agendas de corridas.
-- checkpoint_id = chegada: o ponto com maior tempo do vencedor (os intermédios são sempre mais curtos).
-- Distância validada pelo tempo do vencedor (10 km: 29:08–34:36; meia: 1:06:19–1:11:15).
-- Fora: Meia D'Ouro Run 2025/2026 (só 10 km — a classificação da meia não tem a chegada publicada),
--       Porto de Leixões 2022/2024 (sem data confirmada).
INSERT INTO race_catalog (platform, url, params, series_name, event_name, event_date, city, race_name, distance_m, active)
SELECT 'eventsport', v.url, v.params::jsonb, v.series_name, v.event_name, v.event_date::date, v.city, v.race_name, v.distance_m, true
FROM (VALUES
  ('https://68voltaparanhos.eventsport.net/',          '{"race_id": 1, "checkpoint_id": 2}', 'Volta a Paranhos',                  '68ª Volta a Paranhos 2025',                  '2025-12-08', 'Porto',             '10 km', 10000),
  ('https://67voltaparanhos.eventsport.net/',          '{"race_id": 1, "checkpoint_id": 2}', 'Volta a Paranhos',                  '67ª Volta a Paranhos 2024',                  '2024-12-08', 'Porto',             '10 km', 10000),
  ('https://66voltaparanhos.eventsport.net/',          '{"race_id": 1, "checkpoint_id": 2}', 'Volta a Paranhos',                  '66ª Volta a Paranhos 2023',                  '2023-12-08', 'Porto',             '10 km', 10000),
  ('https://30corridadanau.eventsport.net/',           '{"race_id": 1, "checkpoint_id": 2}', 'Corrida da Nau',                    '30ª Corrida da Nau 2025',                    '2025-09-07', 'Vila do Conde',     '10 km', 10000),
  ('https://29corridadanau.eventsport.net/',           '{"race_id": 1, "checkpoint_id": 2}', 'Corrida da Nau',                    '29ª Corrida da Nau 2024',                    '2024-09-01', 'Vila do Conde',     '10 km', 10000),
  ('https://28corridadanau.eventsport.net/',           '{"race_id": 1, "checkpoint_id": 2}', 'Corrida da Nau',                    '28ª Corrida da Nau 2023',                    '2023-09-03', 'Vila do Conde',     '10 km', 10000),
  ('https://7corridadobombeiro.eventsport.net/',       '{"race_id": 1, "checkpoint_id": 3}', 'Corrida do Bombeiro',               '7ª Corrida do Bombeiro 2025',                '2025-10-19', 'Vila Nova de Gaia', '10 km', 10000),
  ('https://6corridadobombeiro.eventsport.net/',       '{"race_id": 1, "checkpoint_id": 2}', 'Corrida do Bombeiro',               '6ª Corrida do Bombeiro 2024',                '2024-10-20', 'Vila Nova de Gaia', '10 km', 10000),
  ('https://5corridadobombeiro.eventsport.net/',       '{"race_id": 1, "checkpoint_id": 2}', 'Corrida do Bombeiro',               '5ª Corrida do Bombeiro 2023',                '2023-10-22', 'Vila Nova de Gaia', '10 km', 10000),
  ('https://11corridadarepublica.eventsport.net/',     '{"race_id": 1, "checkpoint_id": 2}', 'Corrida da República',              '11ª Corrida da República 2025',              '2025-10-05', 'Rio Tinto',         '10 km', 10000),
  ('https://10corridadarepublica.eventsport.net/',     '{"race_id": 1, "checkpoint_id": 2}', 'Corrida da República',              '10ª Corrida da República 2024',              '2024-10-06', 'Rio Tinto',         '10 km', 10000),
  ('https://11corridafernandaribeiro.eventsport.net/', '{"race_id": 1, "checkpoint_id": 3}', 'Corrida Fernanda Ribeiro',          '11ª Corrida Fernanda Ribeiro 2025',          '2025-05-11', 'Maia',              '10 km', 10000),
  ('https://10corridafernandaribeiro.eventsport.net/', '{"race_id": 1, "checkpoint_id": 3}', 'Corrida Fernanda Ribeiro',          '10ª Corrida Fernanda Ribeiro 2024',          '2024-05-12', 'Maia',              '10 km', 10000),
  ('https://10corridaportucale.eventsport.net/',       '{"race_id": 1, "checkpoint_id": 3}', 'Corrida Portucale',                 '10ª Corrida Portucale 2025',                 '2025-07-13', 'Vila Nova de Gaia', '10 km', 10000),
  ('https://8saosilvestregondomar.eventsport.net/',    '{"race_id": 1, "checkpoint_id": 3}', 'São Silvestre de Gondomar',         '8ª São Silvestre de Gondomar 2024',          '2024-12-14', 'Gondomar',          '10 km', 10000),
  ('https://4corridaportodeviana.eventsport.net/',     '{"race_id": 1, "checkpoint_id": 2}', 'Corrida Porto de Viana',            '4ª Corrida Porto de Viana 2026',             '2026-06-13', 'Viana do Castelo',  '10 km', 10000),
  ('https://3corridaportodeviana.eventsport.net/',     '{"race_id": 1, "checkpoint_id": 2}', 'Corrida Porto de Viana',            '3ª Corrida Porto de Viana 2025',             '2025-06-14', 'Viana do Castelo',  '10 km', 10000),
  ('https://2corridaportodeviana.eventsport.net/',     '{"race_id": 1, "checkpoint_id": 2}', 'Corrida Porto de Viana',            '2ª Corrida Porto de Viana 2024',             '2024-06-15', 'Viana do Castelo',  '10 km', 10000),
  ('https://corridaportodeviana.eventsport.net/',      '{"race_id": 1, "checkpoint_id": 2}', 'Corrida Porto de Viana',            '1ª Corrida Porto de Viana 2023',             '2023-05-20', 'Viana do Castelo',  '10 km', 10000),
  ('https://11corridaportodeleixoes.eventsport.run/',  '{"race_id": 1, "checkpoint_id": 3}', 'Corrida Porto de Leixões',          '11ª Corrida Porto de Leixões 2026',          '2026-09-20', 'Matosinhos',        '10 km', 10000),
  ('https://10corridaportodeleixoes.eventsport.net/',  '{"race_id": 1, "checkpoint_id": 4}', 'Corrida Porto de Leixões',          '10ª Corrida Porto de Leixões 2025',          '2025-09-21', 'Matosinhos',        '10 km', 10000),
  ('https://11mmdourorungondomar.eventsport.run/',     '{"race_id": 3, "checkpoint_id": 2}', 'Meia Maratona D''Ouro Run Gondomar', '11ª Meia Maratona D''Ouro Run Gondomar 2026', '2026-06-07', 'Gondomar',          '10 km', 10000),
  ('https://10mmdourorungondomar.eventsport.net/',     '{"race_id": 3, "checkpoint_id": 2}', 'Meia Maratona D''Ouro Run Gondomar', '10ª Meia Maratona D''Ouro Run Gondomar 2025', '2025-06-08', 'Gondomar',          '10 km', 10000),
  ('https://9mmdourorungondomar.eventsport.net/',      '{"race_id": 2, "checkpoint_id": 4}', 'Meia Maratona D''Ouro Run Gondomar', '9ª Meia Maratona D''Ouro Run Gondomar 2024',  '2024-06-09', 'Gondomar',          'Meia Maratona', 21097),
  ('https://9mmdourorungondomar.eventsport.net/',      '{"race_id": 3, "checkpoint_id": 2}', 'Meia Maratona D''Ouro Run Gondomar', '9ª Meia Maratona D''Ouro Run Gondomar 2024',  '2024-06-09', 'Gondomar',          '10 km', 10000),
  ('https://8mmdourorungondomar.eventsport.net/',      '{"race_id": 2, "checkpoint_id": 4}', 'Meia Maratona D''Ouro Run Gondomar', '8ª Meia Maratona D''Ouro Run Gondomar 2023',  '2023-06-11', 'Gondomar',          'Meia Maratona', 21097),
  ('https://8mmdourorungondomar.eventsport.net/',      '{"race_id": 3, "checkpoint_id": 2}', 'Meia Maratona D''Ouro Run Gondomar', '8ª Meia Maratona D''Ouro Run Gondomar 2023',  '2023-06-11', 'Gondomar',          '10 km', 10000)
) AS v(url, params, series_name, event_name, event_date, city, race_name, distance_m)
ON CONFLICT (platform, url, params) DO UPDATE SET
  series_name = EXCLUDED.series_name, event_name = EXCLUDED.event_name, event_date = EXCLUDED.event_date,
  city = EXCLUDED.city, race_name = EXCLUDED.race_name, distance_m = EXCLUDED.distance_m;

SELECT count(*) AS provas, min(event_date), max(event_date) FROM race_catalog WHERE platform = 'eventsport';
