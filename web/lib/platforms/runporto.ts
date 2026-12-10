// Runporto e sites com o mesmo software (maratonadoporto.com, ...).
// A página de resultados aceita ?name=<nome> (e ?race=<id>) e devolve só esse atleta.
import { parse } from "node-html-parser";
import { emptyHit, genderFrom, getText, nameMatches, normName, parseTimeMs, toInt, type CatalogRace, type Hit } from "./common";

function col(header: string): string | null {
  const h = normName(header);
  if (h === "pos") return "pos";
  if (h.startsWith("pos") && h.includes("esc")) return "posCat";
  if (h.startsWith("esc") || h.startsWith("categ")) return "category";
  if (h.startsWith("dorsal") || h === "bib") return "bib";
  if (h.startsWith("nome") || h === "name") return "name";
  if (h.startsWith("sexo") || h.startsWith("gender") || h.startsWith("genero")) return "gender";
  if (h.startsWith("clube") || h.startsWith("club") || h.startsWith("equipa")) return "club";
  if ((h.includes("tempo") || h.includes("time")) && /chip|liquid|net/.test(h)) return "chip";
  if (h.includes("tempo") || h.includes("time")) return "gun";
  return null;
}

export function parseResults(html: string, baseUrl: string): Hit[] {
  const root = parse(html);
  const table = root.querySelector("table.results-table") ?? root.querySelector("table");
  if (!table) return [];
  const cols = table.querySelectorAll("thead th").map((th) => col(th.text));
  const hits: Hit[] = [];
  for (const tr of table.querySelectorAll("tbody tr")) {
    const tds = tr.querySelectorAll("td");
    if (tds.length < 4) continue;
    const rec: Record<string, string> = {};
    let cert: string | null = null;
    let ref: string | null = null;
    tds.forEach((td, i) => {
      const c = cols[i];
      if (c) rec[c] = td.text.trim();
      const a = td.querySelector("a");
      const href = a?.getAttribute("href") ?? "";
      if (/diploma_pdf/.test(href)) cert = new URL(href, baseUrl).toString();
      if (c === "name" && href) ref = href.replace(/\/$/, "").split("/").pop() ?? null;
      if (c === "gun" && /^\d+$/.test(href)) ref = ref ?? href;
    });
    if (!rec.name) continue;
    const gun = parseTimeMs(rec.gun);
    const chip = parseTimeMs(rec.chip);
    if (!gun && !chip) continue; // só classificados
    hits.push({
      ...emptyHit(rec.name),
      bib: rec.bib || null,
      gender: genderFrom(rec.gender, rec.category),
      category: rec.category || null,
      club: rec.club || null,
      position: toInt(rec.pos),
      positionCategory: toInt(rec.posCat),
      timeOfficialMs: gun,
      timeChipMs: chip,
      certificateUrl: cert,
      sourceRef: ref,
    });
  }
  return hits;
}

export async function search(race: CatalogRace, name: string): Promise<Hit[]> {
  const u = new URL(race.url);
  for (const [k, v] of Object.entries(race.params ?? {})) u.searchParams.set(k, String(v));
  u.searchParams.set("name", name);
  const html = await getText(u.toString());
  return parseResults(html, race.url).filter((h) => nameMatches(name, h.name));
}

export function matchesUrl(url: string): boolean {
  return /(runporto\.com|maratonadoporto\.com|meiamaratonadoporto\.com)\/.*result/i.test(url);
}
