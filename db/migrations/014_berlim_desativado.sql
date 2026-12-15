-- ChipRun — Berlim (mika:timing) responde 403 Forbidden aos pedidos do servidor do ChipRun (no browser funciona).
-- Não contornamos o bloqueio: as edições ficam no catálogo mas inativas até a SCC Events / mika:timing autorizarem.
UPDATE race_catalog SET active = false WHERE platform = 'mikatiming';
