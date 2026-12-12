import { sql } from "./db";

export type AthleteHit = {
  slug: string;
  display_name: string;
  gender: string | null;
  race_count: number;
  clubs: string | null;
};

export async function searchAthletes(q: string): Promise<AthleteHit[]> {
  const term = q.trim();
  if (term.length < 3) return [];
  return sql<AthleteHit[]>`
    WITH q AS (SELECT lower(unaccent(${term})) AS t)
    SELECT a.slug, a.display_name, a.gender,
           count(r.id)::int AS race_count,
           string_agg(DISTINCT r.club, ', ') AS clubs
    FROM athlete a
    CROSS JOIN q
    LEFT JOIN result r ON r.athlete_id = a.id
    WHERE NOT a.hidden
      AND (a.name_norm LIKE '%' || q.t || '%' OR similarity(a.name_norm, q.t) > 0.45)
    GROUP BY a.id, q.t
    ORDER BY similarity(a.name_norm, q.t) DESC, race_count DESC
    LIMIT 50`;
}

export type Athlete = { id: number; slug: string; display_name: string; gender: string | null; claimed: boolean; user_id: string | null };

export async function getAthlete(slug: string): Promise<Athlete | null> {
  const rows = await sql<Athlete[]>`
    SELECT id, slug, display_name, gender, claimed, user_id FROM athlete WHERE slug = ${slug} AND NOT hidden`;
  return rows[0] ?? null;
}

export type BestMark = {
  distance_class: string;
  official_best_ms: number | null;
  overall_best_ms: number;
  race_count: number;
};

export async function getBestMarks(athleteId: number): Promise<BestMark[]> {
  return sql<BestMark[]>`
    SELECT distance_class::text, official_best_ms, overall_best_ms, race_count::int
    FROM athlete_best_mark WHERE athlete_id = ${athleteId}`;
}

export type AthleteResult = {
  result_id: number;
  event_date: Date;
  event_name: string;
  race_id: number;
  race_name: string;
  distance_m: number;
  distance_class: string;
  surface: string;
  homologation: string;
  homologation_url: string | null;
  bib: string | null;
  category: string | null;
  club: string | null;
  position: number | null;
  position_gender: number | null;
  time_official_ms: number | null;
  time_chip_ms: number | null;
  time_ms: number | null;
  status: string;
  trust: string;
  certificate_url: string | null;
  source_url: string | null;
};

export async function getAthleteResults(athleteId: number): Promise<AthleteResult[]> {
  return sql<AthleteResult[]>`
    SELECT re.id AS result_id, e.event_date, e.name AS event_name, ra.id AS race_id, ra.name AS race_name,
           ra.distance_m, ra.distance_class::text, ra.surface::text, ra.homologation::text, ra.homologation_url,
           re.bib, re.category, re.club, re.position, re.position_gender,
           re.time_official_ms, re.time_chip_ms, re.time_ms, re.status::text, re.trust::text,
           re.certificate_url, COALESCE(re.source_url, ra.source_url, e.source_url) AS source_url
    FROM result_effective re
    JOIN race ra ON ra.id = re.race_id
    JOIN event e ON e.id = ra.event_id
    WHERE re.athlete_id = ${athleteId}
    ORDER BY e.event_date DESC`;
}

export type RaceInfo = {
  id: number;
  name: string;
  distance_m: number;
  distance_class: string;
  surface: string;
  homologation: string;
  homologation_url: string | null;
  source_url: string | null;
  event_name: string;
  event_date: Date;
  city: string | null;
  platform: string | null;
  finishers: number;
};

export async function getRace(id: number): Promise<RaceInfo | null> {
  const rows = await sql<RaceInfo[]>`
    SELECT ra.id, ra.name, ra.distance_m, ra.distance_class::text, ra.surface::text, ra.homologation::text,
           ra.homologation_url, COALESCE(ra.source_url, e.source_url) AS source_url,
           e.name AS event_name, e.event_date, e.city, sp.name AS platform,
           (SELECT count(*)::int FROM result r WHERE r.race_id = ra.id AND r.status = 'finisher') AS finishers
    FROM race ra JOIN event e ON e.id = ra.event_id
    LEFT JOIN source_platform sp ON sp.id = e.platform_id
    WHERE ra.id = ${id}`;
  return rows[0] ?? null;
}

export type RaceRow = {
  position: number | null;
  position_gender: number | null;
  bib: string | null;
  name: string;
  slug: string | null;
  gender: string | null;
  category: string | null;
  club: string | null;
  time_official_ms: number | null;
  time_chip_ms: number | null;
  status: string;
};

export async function getRaceResults(raceId: number, gender?: string): Promise<RaceRow[]> {
  const g = gender === "M" || gender === "F" ? gender : null;
  return sql<RaceRow[]>`
    SELECT r.position, r.position_gender, r.bib,
           CASE WHEN a.hidden THEN 'Atleta (removido a pedido)' ELSE COALESCE(a.display_name, r.name_raw) END AS name,
           CASE WHEN a.hidden THEN NULL ELSE a.slug END AS slug,
           r.gender, r.category, r.club, r.time_official_ms, r.time_chip_ms, r.status::text
    FROM result r LEFT JOIN athlete a ON a.id = r.athlete_id
    WHERE r.race_id = ${raceId} AND (${g}::char IS NULL OR r.gender = ${g}::char)
    ORDER BY (r.status <> 'finisher'), r.position NULLS LAST, COALESCE(r.time_chip_ms, r.time_official_ms)
    LIMIT 5000`;
}

export type RecentRace = {
  race_id: number;
  event_name: string;
  race_name: string;
  event_date: Date;
  city: string | null;
  homologation: string;
  finishers: number;
};

export async function getRecentRaces(limit = 20): Promise<RecentRace[]> {
  return sql<RecentRace[]>`
    SELECT ra.id AS race_id, e.name AS event_name, ra.name AS race_name, e.event_date, e.city,
           ra.homologation::text,
           (SELECT count(*)::int FROM result r WHERE r.race_id = ra.id AND r.status = 'finisher') AS finishers
    FROM race ra JOIN event e ON e.id = ra.event_id
    ORDER BY e.event_date DESC, ra.id DESC
    LIMIT ${limit}`;
}

export async function getStats(): Promise<{ results: number; athletes: number; races: number }> {
  const [row] = await sql<{ results: number; athletes: number; races: number }[]>`
    SELECT (SELECT count(*)::int FROM result) AS results,
           (SELECT count(*)::int FROM athlete WHERE NOT hidden) AS athletes,
           (SELECT count(*)::int FROM race) AS races`;
  return row;
}
