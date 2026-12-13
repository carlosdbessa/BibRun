// Descoberta automática de provas novas da EventSport.
// eventsport.pt tem uma página por evento, com o link para os resultados em <prova>.eventsport.run.
// Cada prova nova é validada (distância pelo nome + ritmo do vencedor) antes de entrar no catálogo.
import { parse } from "node-html-parser";
import { sql } from "../db";
import { getText, parseTimeMs } from "../platforms/common";
import { eventsportRows } from "../platforms/others";

const HOME = "https://eventsport.pt/";
const NOT_EVENTS = /^(quem-somos|servicos|noticias.*|contatos.*|recrutamento|politica-privacidade|author|calendario.*|category|tag|wp-.*)$/;
const MONTHS: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
};
// Ritmo do vencedor (min/km) aceite: fora disto a distância ou o ponto de chegada estão errados.
const PACE_MIN = 2.55, PACE_MAX = 3.6;

const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Páginas de evento ligadas a partir da página inicial (um só segmento no caminho). */
export function eventPagesFromHome(html: string): string[] {
  const out = new Set<string>();
  for (const a of parse(html).querySelectorAll("a")) {
    const href = a.getAttribute("href") ?? "";
    const m = href.match(/^https:\/\/eventsport\.pt\/([a-z0-9-]+)\/?$/i);
    if (m && !NOT_EVENTS.test(m[1].toLowerCase())) out.add(`${HOME}${m[1].toLowerCase()}/`);
  }
  return [...out];
}

/** Título, links de resultados (.eventsport.run) e data do evento a partir da página do evento. */
export function eventFromPage(html: string): { title: string; runUrls: string[]; date: string | null } {
  const root = parse(html);
  const title = (root.querySelector("title")?.text ?? "").replace(/\s*[|»].*$/, "").trim();
  const runUrls = [...new Set((html.match(/https?:\/\/[a-z0-9-]+\.eventsport\.run\b/gi) ?? []).map((u) => `${u.toLowerCase().replace(/^http:/, "https:")}/`))];
  const text = strip(root.querySelector("body")?.text ?? html);
  let date: string | null = null;
  const d = text.match(/\b(\d{1,2})\s+de\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+de\s+(20\d\d))?/);
  if (d) {
    const year = d[3] ?? text.match(/\b(20[2-9]\d)\b/)?.[1];
    if (year) date = `${year}-${String(MONTHS[d[2]]).padStart(2, "0")}-${d[1].padStart(2, "0")}`;
  }
  return { title, runUrls, date };
}

/** Provas (1.º seletor) da página de resultados. */
export function racesFromResultsPage(html: string): { id: string; name: string }[] {
  const sel = parse(html).querySelectorAll("select")[0];
  return (sel?.querySelectorAll("option") ?? [])
    .map((o) => ({ id: o.getAttribute("value") ?? "", name: o.text.trim() }))
    .filter((r) => /^\d+$/.test(r.id));
}

/** Distância pelo nome da prova; null para caminhadas, provas de crianças e nomes sem distância. */
export function distanceFromName(name: string): number | null {
  const n = strip(name);
  if (/caminhad|walk|pequen|kids|infantil|crianc|jovem|jovens|estafeta/.test(n)) return null;
  if (/meia[\s-]*maratona|half/.test(n)) return 21097;
  if (/\bmaratona\b|marathon/.test(n)) return 42195;
  const km = n.match(/(\d+(?:[.,]\d+)?)\s*km/);
  if (!km) return null;
  const m = Math.round(Number(km[1].replace(",", ".")) * 1000);
  return m >= 3000 && m <= 50000 ? m : null;
}

export function raceLabel(m: number): string {
  if (m === 42195) return "Maratona";
  if (m === 21097) return "Meia Maratona";
  return `${String(m / 1000).replace(".", ",")} km`;
}

/** Tempo do vencedor (ms) de uma resposta do rankinglist, ou null se vazia. */
export function winnerMs(text: string): number | null {
  const times = eventsportRows(text)
    .map((r) => parseTimeMs(r.time) ?? parseTimeMs(r.time_official))
    .filter((t): t is number => t != null);
  return times.length ? Math.min(...times) : null;
}

export function paceOk(winner: number, distanceM: number): boolean {
  const pace = winner / 60000 / (distanceM / 1000);
  return pace >= PACE_MIN && pace <= PACE_MAX;
}

/** Nome da série: título sem a edição ("10ª ") nem o ano. */
export function seriesName(title: string): string {
  return title.replace(/^\s*\d+\s*(ª|º|a|o)?\.?\s+/i, "").replace(/\b(19|20)\d{2}\b/g, "").replace(/\s+/g, " ").trim();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type DiscoveryReport = { added: string[]; skipped: string[]; errors: string[]; partial: boolean };

/** Corre a descoberta. 1 pedido por segundo, sem cache; para antes de `deadline` (ms epoch). */
export async function discoverEventsport(deadline: number, today = new Date().toISOString().slice(0, 10)): Promise<DiscoveryReport> {
  const report: DiscoveryReport = { added: [], skipped: [], errors: [], partial: false };
  const get = async (url: string) => {
    await sleep(1000);
    return getText(url, {}, 0);
  };
  const known = new Set(
    (await sql<{ k: string }[]>`
      SELECT url || '#' || (params->>'race_id') AS k FROM race_catalog WHERE platform = 'eventsport'`).map((r) => r.k),
  );

  const knownUrls = new Set([...known].map((k) => k.split("#")[0]));

  const pages = eventPagesFromHome(await get(HOME));
  for (const page of pages) {
    if (Date.now() > deadline) { report.partial = true; break; }
    let ev;
    try { ev = eventFromPage(await get(page)); } catch (e) { report.errors.push(`${page}: ${(e as Error).message}`); continue; }
    if (!ev.runUrls.length) continue;
    if (!ev.date || ev.date > today) { report.skipped.push(`${ev.title}: sem data ou ainda não aconteceu (${ev.date ?? "?"})`); continue; }
    const year = ev.date.slice(0, 4);
    const eventName = /\b(19|20)\d{2}\b/.test(ev.title) ? ev.title : `${ev.title} ${year}`;

    for (const url of ev.runUrls) {
      if (Date.now() > deadline) { report.partial = true; break; }
      // Já no catálogo, ou site de provas de crianças: não volta a ser visitado.
      if (knownUrls.has(url) || /pequen|kids|infantil|crianc/.test(url)) continue;
      let races;
      try { races = racesFromResultsPage(await get(url)); } catch (e) { report.errors.push(`${url}: ${(e as Error).message}`); continue; }
      for (const race of races) {
        if (known.has(`${url}#${race.id}`)) continue;
        const dist = distanceFromName(race.name);
        if (!dist) { report.skipped.push(`${eventName} — ${race.name}: distância desconhecida ou não competitiva`); continue; }
        // O ponto de chegada é o que tem o vencedor mais lento (os outros são intermédios).
        let best: { cp: number; ms: number } | null = null;
        for (let cp = 1; cp <= 6 && Date.now() < deadline; cp++) {
          const q = new URLSearchParams({ race_id: race.id, checkpoint_id: String(cp), full_category: "", category_id: "0", gender_id: "0", option: "" });
          let ms: number | null = null;
          try { ms = winnerMs(await get(`${url.replace(/\/$/, "")}/default/app/rankinglist?${q}`)); } catch { ms = null; }
          if (ms == null) { if (best) break; continue; }
          if (!best || ms > best.ms) best = { cp, ms };
        }
        if (!best) { report.skipped.push(`${eventName} — ${race.name}: ainda sem resultados`); continue; }
        if (!paceOk(best.ms, dist)) { report.skipped.push(`${eventName} — ${race.name}: ritmo do vencedor não bate com ${dist} m`); continue; }
        await sql`
          INSERT INTO race_catalog (platform, url, params, series_name, event_name, event_date, city, race_name, distance_m, active, added_by)
          VALUES ('eventsport', ${url}, ${sql.json({ race_id: Number(race.id), checkpoint_id: best.cp })}, ${seriesName(ev.title)},
                  ${eventName}, ${ev.date}, NULL, ${raceLabel(dist)}, ${dist}, true, 'auto')
          ON CONFLICT (platform, url, params) DO NOTHING`;
        known.add(`${url}#${race.id}`);
        report.added.push(`${eventName} — ${raceLabel(dist)} (${ev.date})`);
      }
    }
  }
  return report;
}
