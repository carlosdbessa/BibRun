-- BibRun — datas confirmadas das edições da Maratona do Porto (fontes: AIMS, organização, Lusa/imprensa).
-- Ativa no catálogo as edições cuja data passou a estar confirmada. Pode correr-se várias vezes.
UPDATE race_catalog c
SET event_date = d.dt::date, active = true
FROM (VALUES
  ('2011', '2011-11-06'),  -- AIMS
  ('2012', '2012-10-28'),  -- AIMS (outubro!)
  ('2013', '2013-11-03'),  -- AIMS
  ('2014', '2014-11-02'),  -- AIMS
  ('2015', '2015-11-08'),  -- AIMS + maratonadoporto.com
  ('2016', '2016-11-06'),  -- maratonadoporto.com (expo 4–5 nov, prova no domingo)
  ('2017', '2017-11-05'),  -- revista oficial 2017
  ('2021', '2021-11-07'),  -- watchathletics
  ('2022', '2022-11-06'),  -- AIMS
  ('2023', '2023-11-05'),  -- Lusa / Revista Atletismo
  ('2024', '2024-11-03'),  -- Lusa
  ('2025', '2025-11-02')   -- ahotu / imprensa
) AS d(y, dt)
WHERE c.platform = 'maratonadoporto'
  AND c.url = 'https://www.maratonadoporto.com/pt/resultados-' || d.y || '/';

SELECT url, event_date, active FROM race_catalog
WHERE platform = 'maratonadoporto' ORDER BY event_date NULLS LAST, url;
