// Pesquisa a pedido: procura um nome nas provas do catálogo, sem guardar nada.
import type { CatalogRace, Hit } from "./common";
import { SEARCHERS } from "./others";
import * as runporto from "./runporto";

export type { CatalogRace, Hit } from "./common";

const ALL: Record<string, (race: CatalogRace, name: string) => Promise<Hit[]>> = {
  runporto: runporto.search,
  maratonadoporto: runporto.search,
  ...SEARCHERS,
};

export type RaceSearch = { race: CatalogRace; hits: Hit[]; error?: string };

export async function searchRaces(races: CatalogRace[], name: string, concurrency = 5): Promise<RaceSearch[]> {
  const out: RaceSearch[] = new Array(races.length);
  let next = 0;
  async function worker() {
    while (next < races.length) {
      const i = next++;
      const race = races[i];
      const fn = ALL[race.platform];
      if (!fn) {
        out[i] = { race, hits: [], error: "plataforma sem pesquisa" };
        continue;
      }
      try {
        out[i] = { race, hits: await fn(race, name) };
      } catch (e) {
        out[i] = { race, hits: [], error: e instanceof Error ? e.message : String(e) };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, races.length) }, worker));
  return out;
}

export type DetectedLink = { platform: string; url: string; params: Record<string, string | number> };

/** Reconhece o link de uma classificação colado pelo atleta. */
export function detectLink(raw: string): DetectedLink | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");
  const clean = `${u.protocol}//${u.host}${u.pathname}`;
  if (/maratonadoporto\.com$/.test(host) && /result/i.test(u.pathname)) {
    const race = u.searchParams.get("race");
    return { platform: "maratonadoporto", url: clean, params: race ? { race } : {} };
  }
  if (/runporto\.com$/.test(host) && /resultados/i.test(u.pathname)) {
    const path = u.pathname.slice(0, u.pathname.indexOf("/resultados") + "/resultados".length) + "/";
    const race = u.searchParams.get("race");
    return { platform: "runporto", url: `${u.protocol}//${u.host}${path}`, params: race ? { race } : {} };
  }
  if (/recordepessoal\.pt$/.test(host) && u.searchParams.get("class")) {
    const cls = u.searchParams.get("class")!;
    return { platform: "recordepessoal", url: `https://www.recordepessoal.pt/resultados?class=${cls}`, params: { class: cls } };
  }
  const uuid = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
  if (uuid) {
    const key = raw.match(new RegExp(`${uuid}/([^/?#]+)`, "i"))?.[1];
    if (key) return { platform: "timingsense", url: raw.trim(), params: { competition: uuid.toLowerCase(), race: decodeURIComponent(key) } };
  }
  if (/eventsport\.(run|net|pt)$/.test(host) && host.split(".").length >= 3) {
    return { platform: "eventsport", url: `${u.protocol}//${u.host}/`, params: { race_id: 1, checkpoint_id: 2 } };
  }
  const st = u.pathname.match(/evento\/(\d+)/);
  if (/sinctime\.(com|pt)$/.test(host) && st) {
    return { platform: "sinctime", url: `https://www.sinctime.com/evento/${st[1]}/resultados-live`, params: { event: st[1] } };
  }
  return null;
}

export const SUPPORTED_SITES = [
  "Runporto", "Maratona do Porto", "Recorde Pessoal", "Xistarca e outras com Timingsense", "EventSport", "SincTime",
];
