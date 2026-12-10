-- BibRun — junta edições duplicadas (mesma série, mesma data), criadas antes da correção em saveClaims.
-- Mantém a edição mais antiga; move as provas/resultados da duplicada; apaga a duplicada já vazia.
BEGIN;

CREATE TEMP TABLE dup ON COMMIT DROP AS
SELECT e.id AS dup_id,
       (SELECT min(k.id) FROM event k WHERE k.series_id = e.series_id AND k.event_date = e.event_date) AS keep_id
FROM event e;
DELETE FROM dup WHERE dup_id = keep_id;

-- 1) Provas da duplicada que já existem na edição a manter (mesmo nome): mover os resultados
UPDATE result r SET race_id = rk.id
FROM race rd JOIN dup d ON d.dup_id = rd.event_id
JOIN race rk ON rk.event_id = d.keep_id AND rk.name = rd.name
WHERE r.race_id = rd.id
  AND NOT EXISTS (SELECT 1 FROM result x WHERE x.race_id = rk.id AND x.bib IS NOT DISTINCT FROM r.bib AND x.name_raw = r.name_raw);

-- 2) Provas da duplicada sem par na edição a manter: passam para a edição a manter
UPDATE race rd SET event_id = d.keep_id
FROM dup d
WHERE rd.event_id = d.dup_id
  AND NOT EXISTS (SELECT 1 FROM race rk WHERE rk.event_id = d.keep_id AND rk.name = rd.name);

-- 3) Apagar as edições duplicadas que ficaram sem resultados
DELETE FROM event e USING dup d
WHERE e.id = d.dup_id
  AND NOT EXISTS (SELECT 1 FROM race ra JOIN result r ON r.race_id = ra.id WHERE ra.event_id = e.id);

COMMIT;

SELECT e.id, e.name, e.event_date, count(r.id) AS resultados
FROM event e JOIN race ra ON ra.event_id = e.id LEFT JOIN result r ON r.race_id = ra.id
GROUP BY e.id ORDER BY e.event_date DESC;
