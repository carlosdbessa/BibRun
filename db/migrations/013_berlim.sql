-- ChipRun — Maratona e Meia Maratona de Berlim (SCC Events), resultados em mika:timing.
-- Formulário público de pesquisa por apelido + nome próprio; só entram atletas com nacionalidade POR.
-- event = código da prova "Runner"/"Läufer" de cada edição (lido na página de pesquisa de cada ano).
INSERT INTO source_platform (code, name, website)
VALUES ('mikatiming', 'mika:timing', 'https://www.mikatiming.com')
ON CONFLICT (code) DO NOTHING;

INSERT INTO race_catalog (platform, url, params, series_name, event_name, event_date, city, race_name, distance_m, active)
SELECT 'mikatiming', v.url, jsonb_build_object('event', v.ev, 'nation', 'POR'), v.series, v.name, v.d::date, 'Berlim (Alemanha)', v.race, v.dist, true
FROM (VALUES
  ('https://berlin.r.mikatiming.com/2026/', 'BML_HCH3C0OH37C', 'Maratona de Berlim', 'BMW Berlin-Marathon 2026', '2026-09-27', 'Maratona', 42195),
  ('https://berlin.r.mikatiming.com/2025/', 'BML_HCH3C0OH2F2', 'Maratona de Berlim', 'BMW Berlin-Marathon 2025', '2025-09-21', 'Maratona', 42195),
  ('https://berlin.r.mikatiming.com/2024/', 'BML_HCH3C0OH266', 'Maratona de Berlim', 'BMW Berlin-Marathon 2024', '2024-09-29', 'Maratona', 42195),
  ('https://berlin.r.mikatiming.com/2023/', 'BML',             'Maratona de Berlim', 'BMW Berlin-Marathon 2023', '2023-09-24', 'Maratona', 42195),
  ('https://berlin.r.mikatiming.com/2022/', 'BML',             'Maratona de Berlim', 'BMW Berlin-Marathon 2022', '2022-09-25', 'Maratona', 42195),
  ('https://berlin.r.mikatiming.com/2021/', 'BML',             'Maratona de Berlim', 'BMW Berlin-Marathon 2021', '2021-09-26', 'Maratona', 42195),
  ('https://berlinerhm.r.mikatiming.net/2026/', 'HML_HCH3C0OH375', 'Meia Maratona de Berlim', 'Generali Berliner Halbmarathon 2026', '2026-03-29', 'Meia Maratona', 21097),
  ('https://berlinerhm.r.mikatiming.net/2025/', 'HML',             'Meia Maratona de Berlim', 'Generali Berliner Halbmarathon 2025', '2025-04-06', 'Meia Maratona', 21097),
  ('https://berlinerhm.r.mikatiming.net/2023/', 'HML',             'Meia Maratona de Berlim', 'Generali Berliner Halbmarathon 2023', '2023-04-02', 'Meia Maratona', 21097)
) AS v(url, ev, series, name, d, race, dist)
ON CONFLICT (platform, url, params) DO UPDATE SET
  event_name = EXCLUDED.event_name, event_date = EXCLUDED.event_date, city = EXCLUDED.city, active = true;

SELECT event_name, event_date FROM race_catalog WHERE platform = 'mikatiming' ORDER BY event_date DESC;
