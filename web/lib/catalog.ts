import { sql } from "./db";
import type { CatalogRace, Hit } from "./platforms/common";
import { displayName, normName, slugify } from "./platforms/common";

/** Plataformas com pesquisa global por nome: não se consultam prova a prova. */
export const GLOBAL_PLATFORMS = ["xistarca"];

/** Máximo de provas consultadas numa pesquisa (cada uma é um pedido à plataforma). */
export const MAX_SEARCH = 300;

export async function catalogRaces(opts: { year?: string | null; distance?: string | null; only?: number | null }) {
  const year = opts.year && /^\d{4}$/.test(opts.year) ? Number(opts.year) : null;
  const dist = opts.distance && /^\d+$/.test(opts.distance) ? Number(opts.distance) : null;
  const only = opts.only ?? null;
  return sql<CatalogRace[]>`
    SELECT id, platform, url, params, series_name, event_name, event_date, city, race_name, distance_m,
           surface::text, homologation::text
    FROM race_catalog
    WHERE active AND event_date IS NOT NULL
      AND (${only}::int IS NULL OR id = ${only}::int)
      AND (${only}::int IS NOT NULL OR platform <> ALL(${GLOBAL_PLATFORMS}::text[]))
      AND (${year}::int IS NULL OR extract(year FROM event_date) = ${year}::int)
      AND (${dist}::int IS NULL OR abs(distance_m - ${dist}::int) <= greatest(150, ${dist}::int * 0.03))
    ORDER BY event_date DESC
    LIMIT ${MAX_SEARCH + 1}`;
}

/** Provas do catálogo de uma plataforma pelos ids da própria plataforma (params.id), com os mesmos filtros. */
export async function catalogRacesByIds(platform: string, ids: string[], opts: { year?: string | null; distance?: string | null }) {
  if (ids.length === 0) return [];
  const year = opts.year && /^\d{4}$/.test(opts.year) ? Number(opts.year) : null;
  const dist = opts.distance && /^\d+$/.test(opts.distance) ? Number(opts.distance) : null;
  return sql<CatalogRace[]>`
    SELECT id, platform, url, params, series_name, event_name, event_date, city, race_name, distance_m,
           surface::text, homologation::text
    FROM race_catalog
    WHERE active AND event_date IS NOT NULL AND platform = ${platform} AND params->>'id' = ANY(${ids}::text[])
      AND (${year}::int IS NULL OR extract(year FROM event_date) = ${year}::int)
      AND (${dist}::int IS NULL OR abs(distance_m - ${dist}::int) <= greatest(150, ${dist}::int * 0.03))
    ORDER BY event_date DESC`;
}

export async function catalogStats(opts: { globalOnly?: boolean } = {}) {
  const g = opts.globalOnly ?? false;
  const [row] = await sql<{ races: number; first: Date | null; last: Date | null }[]>`
    SELECT count(*)::int AS races, min(event_date) AS first, max(event_date) AS last
    FROM race_catalog WHERE active AND event_date IS NOT NULL
      AND (NOT ${g}::boolean OR platform = ANY(${GLOBAL_PLATFORMS}::text[]))`;
  return row;
}

/** Números da página inicial: dimensão do catálogo onde procuramos. */
export async function homeStats() {
  const [row] = await sql<{ races: number; first_year: number | null; platforms: number }[]>`
    SELECT count(*)::int AS races,
           extract(year FROM min(event_date))::int AS first_year,
           count(DISTINCT platform)::int AS platforms
    FROM race_catalog WHERE active AND event_date IS NOT NULL`;
  return row;
}

export async function addCatalogRace(r: {
  platform: string; url: string; params: Record<string, string | number>; event_name: string; event_date: string;
  city: string | null; race_name: string; distance_m: number;
}): Promise<number> {
  const [row] = await sql<{ id: number }[]>`
    INSERT INTO race_catalog (platform, url, params, series_name, event_name, event_date, city, race_name, distance_m, added_by)
    VALUES (${r.platform}, ${r.url}, ${sql.json(r.params)}, ${r.event_name.replace(/\b(19|20)\d{2}\b/g, "").replace(/\s+/g, " ").trim()},
            ${r.event_name}, ${r.event_date}, ${r.city}, ${r.race_name}, ${r.distance_m}, 'atleta')
    ON CONFLICT (platform, url, params) DO UPDATE SET active = true
    RETURNING id`;
  return row.id;
}

function distanceClass(m: number): string {
  const classes: [string, number, number][] = [
    ["5K", 5000, 150], ["10K", 10000, 300], ["15K", 15000, 400], ["HALF", 21097, 500], ["MARATHON", 42195, 800],
  ];
  return classes.find(([, ref, tol]) => Math.abs(m - ref) <= tol)?.[0] ?? "OTHER";
}

/** Grava os resultados confirmados pelo atleta. Devolve o slug do perfil. */
export type SaveOutcome = { slug: string; saved: number; taken: number };

/**
 * Guarda as provas confirmadas no perfil ligado à conta (userId).
 * Perfil: o da conta; se ainda não houver, adota um perfil por reclamar com o mesmo nome, ou cria um novo.
 * Um resultado que já pertence ao perfil de OUTRA conta não muda de dono (conta para "taken").
 */
export async function saveClaims(userId: string, athleteName: string, claims: { c: number; h: Hit }[]): Promise<SaveOutcome> {
  return sql.begin(async (tx) => {
    const key = normName(athleteName);
    let [athlete] = await tx<{ id: number; slug: string }[]>`SELECT id, slug FROM athlete WHERE user_id = ${userId}`;
    if (!athlete) {
      [athlete] = await tx<{ id: number; slug: string }[]>`
        UPDATE athlete SET user_id = ${userId}, claimed = true
        WHERE id = (SELECT id FROM athlete WHERE name_norm = ${key} AND user_id IS NULL AND NOT hidden
                    ORDER BY claimed DESC, id LIMIT 1 FOR UPDATE)
        RETURNING id, slug`;
    }
    if (!athlete) {
      const base = slugify(athleteName) || "atleta";
      let slug = base;
      for (let n = 2; (await tx`SELECT 1 FROM athlete WHERE slug = ${slug}`).length; n++) slug = `${base}-${n}`;
      const gender = claims.map((c) => c.h.gender).find(Boolean) ?? null;
      [athlete] = await tx<{ id: number; slug: string }[]>`
        INSERT INTO athlete (display_name, name_norm, gender, slug, user_id, claimed)
        VALUES (${displayName(athleteName)}, ${key}, ${gender}, ${slug}, ${userId}, true)
        RETURNING id, slug`;
    }
    let saved = 0;
    let taken = 0;
    for (const { c, h } of claims) {
      const [cat] = await tx<(CatalogRace & { platform_id: number })[]>`
        SELECT rc.*, sp.id AS platform_id FROM race_catalog rc JOIN source_platform sp ON sp.code = rc.platform WHERE rc.id = ${c}`;
      if (!cat || !cat.event_date) continue;
      const date = new Date(cat.event_date).toISOString().slice(0, 10);
      const seriesName = cat.series_name || cat.event_name;
      const [series] = await tx<{ id: number }[]>`
        INSERT INTO series (name, slug) VALUES (${seriesName}, ${slugify(seriesName)})
        ON CONFLICT (slug) DO UPDATE SET name = series.name RETURNING id`;
      // A mesma série no mesmo dia é a mesma edição, venha ela de onde vier (importação, pesquisa, link colado).
      let [event] = await tx<{ id: number }[]>`
        SELECT id FROM event WHERE series_id = ${series.id} AND event_date = ${date} ORDER BY id LIMIT 1`;
      if (!event) {
        [event] = await tx<{ id: number }[]>`
          INSERT INTO event (series_id, name, slug, event_date, city, platform_id, source_url)
          VALUES (${series.id}, ${cat.event_name}, ${`${slugify(cat.event_name)}-${date}`}, ${date}, ${cat.city}, ${cat.platform_id}, ${cat.url})
          ON CONFLICT (slug) DO UPDATE SET source_url = COALESCE(event.source_url, EXCLUDED.source_url) RETURNING id`;
      }
      const [race] = await tx<{ id: number }[]>`
        INSERT INTO race (event_id, name, distance_m, distance_class, surface, homologation, source_url)
        VALUES (${event.id}, ${cat.race_name}, ${cat.distance_m}, ${distanceClass(cat.distance_m)}, ${cat.surface},
                ${cat.homologation}, ${cat.url})
        ON CONFLICT (event_id, name) DO UPDATE SET source_url = EXCLUDED.source_url RETURNING id`;
      await tx`
        INSERT INTO result (race_id, athlete_id, bib, name_raw, gender, category, club, position, position_gender,
                            position_category, time_official_ms, time_chip_ms, status, trust, certificate_url, source_url, source_ref)
        VALUES (${race.id}, ${athlete.id}, ${h.bib}, ${h.name}, ${h.gender}, ${h.category}, ${h.club}, ${h.position},
                ${h.positionGender}, ${h.positionCategory}, ${h.timeOfficialMs}, ${h.timeChipMs}, 'finisher', 'verificado',
                ${h.certificateUrl}, ${cat.url}, ${h.sourceRef})
        ON CONFLICT (race_id, bib, name_raw) DO UPDATE SET athlete_id = EXCLUDED.athlete_id,
            time_official_ms = EXCLUDED.time_official_ms, time_chip_ms = EXCLUDED.time_chip_ms,
            position = EXCLUDED.position, certificate_url = COALESCE(EXCLUDED.certificate_url, result.certificate_url)
        WHERE result.athlete_id IS NULL OR result.athlete_id = EXCLUDED.athlete_id
           OR NOT EXISTS (SELECT 1 FROM athlete o WHERE o.id = result.athlete_id AND o.user_id IS NOT NULL)
        RETURNING id`.then((r) => (r.length ? saved++ : taken++));
    }
    return { slug: athlete.slug, saved, taken };
  });
}

export type ClaimState = "mine" | "other" | null;

/**
 * Para cada resultado encontrado na pesquisa, diz se já está guardado: no perfil da conta ("mine"),
 * no perfil de outra conta ("other") ou em nenhum (null). Reconhece pela data da edição, pela distância
 * e pelo dorsal (ou, sem dorsal, pelo nome) — funciona também para resultados importados.
 */
export async function claimStates(
  items: { date: string; distance_m: number; bib: string | null; name: string }[],
  userId: string | null,
): Promise<ClaimState[]> {
  if (items.length === 0) return [];
  const dates = [...new Set(items.map((i) => i.date))];
  const bibs = [...new Set(items.map((i) => i.bib).filter((b): b is string => Boolean(b)))];
  const names = [...new Set(items.map((i) => i.name))];
  const rows = await sql<{ bib: string | null; name_raw: string; event_date: Date; distance_m: number; user_id: string | null }[]>`
    SELECT r.bib, r.name_raw, e.event_date, ra.distance_m, a.user_id
    FROM result r JOIN race ra ON ra.id = r.race_id JOIN event e ON e.id = ra.event_id JOIN athlete a ON a.id = r.athlete_id
    WHERE e.event_date = ANY(${dates}::date[]) AND (r.bib = ANY(${bibs}::text[]) OR r.name_raw = ANY(${names}::text[]))`;
  return items.map((it) => {
    const m = rows.find((r) => {
      const sameDate = new Date(r.event_date).toISOString().slice(0, 10) === it.date;
      const sameDist = Math.abs(r.distance_m - it.distance_m) <= Math.max(150, it.distance_m * 0.03);
      const samePerson = it.bib && r.bib ? r.bib === it.bib : normName(r.name_raw) === normName(it.name);
      return sameDate && sameDist && samePerson;
    });
    if (!m || !m.user_id) return null;
    return m.user_id === userId ? "mine" : "other";
  });
}
