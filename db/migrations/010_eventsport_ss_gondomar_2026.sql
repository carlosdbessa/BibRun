-- ChipRun — EventSport: 10ª São Silvestre de Gondomar (2026-12-12), classificação provisória.
-- 10 km, race_id 1, checkpoint 3 = "Final" (vencedor 31:49).
INSERT INTO race_catalog (platform, url, params, series_name, event_name, event_date, city, race_name, distance_m, active)
VALUES ('eventsport', 'https://10saosilvestregondomar.eventsport.run/', '{"race_id": 1, "checkpoint_id": 3}'::jsonb,
        'São Silvestre de Gondomar', '10ª São Silvestre de Gondomar 2026', '2026-12-12', 'Gondomar', '10 km', 10000, true)
ON CONFLICT (platform, url, params) DO UPDATE SET
  series_name = EXCLUDED.series_name, event_name = EXCLUDED.event_name, event_date = EXCLUDED.event_date,
  city = EXCLUDED.city, active = true;

SELECT event_name, event_date, params FROM race_catalog WHERE platform = 'eventsport' AND series_name = 'São Silvestre de Gondomar' ORDER BY event_date DESC;
