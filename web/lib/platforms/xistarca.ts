// Xistarca (xistarca.pt/historico): histórico de todas as provas desde 2015.
// - Pesquisa global por nome:  /historico/?q=<nome>&pg=<n>   → prova (id), data, posição, escalão, tempo
// - Página da prova filtrada:  /historico/<id>-<slug>/?q=<nome> → dorsal, equipa, pos. escalão, tempo bruto e líquido
// Uma pesquisa = 1 pedido global + 1 pedido por prova onde o nome aparece (em vez de 1 por prova do catálogo).
import { parse } from "node-html-parser";
import { emptyHit, genderFrom, getText, nameMatches, normName, parseTimeMs, toInt, type CatalogRace, type Hit } from "./common";

const BASE = "https://xistarca.pt/historico/";
const MAX_PAGES = 3; // 300 resultados chegam para um nome completo

export type XsGlobalRow = { provaId: string; provaUrl: string; athlete: string; position: number | null; category: string | null; timeMs: number | null };

export function parseGlobal(html: string): { rows: XsGlobalRow[]; hasNext: boolean } {
  const root = parse(html);
  const rows: XsGlobalRow[] = [];
  for (const tr of root.querySelectorAll("table tbody tr")) {
    const th = tr.querySelector("th");
    const tds = tr.querySelectorAll("td");
    const a = tds[0]?.querySelector("a");
    const href = a?.getAttribute("href") ?? "";
    const id = href.match(/historico\/(\d+)-/)?.[1];
    if (!th || !id) continue;
    rows.push({
      provaId: id,
      provaUrl: href.split("?")[0],
      athlete: th.text.trim(),
      position: toInt(tds[2]?.text),
      category: tds[3]?.text.trim() || null,
      timeMs: parseTimeMs(tds[4]?.text),
    });
  }
  const hasNext = root.querySelectorAll("a").some((x) => /[?&]pg=\d+/.test(x.getAttribute("href") ?? "") && /seguinte/i.test(x.text));
  return { rows, hasNext };
}

/** Provas (ids) onde aparece um atleta com todas as palavras do nome pedido. */
export async function searchAll(name: string): Promise<XsGlobalRow[]> {
  const out: XsGlobalRow[] = [];
  for (let pg = 1; pg <= MAX_PAGES; pg++) {
    const url = `${BASE}?q=${encodeURIComponent(name)}${pg > 1 ? `&pg=${pg}` : ""}`;
    const { rows, hasNext } = parseGlobal(await getText(url));
    out.push(...rows.filter((r) => nameMatches(name, r.athlete)));
    if (!hasNext) break;
  }
  return out;
}

function col(header: string): string | null {
  const h = normName(header);
  if (h === "pos") return "pos";
  if (h.startsWith("pos") && h.includes("esc")) return "posCat";
  if (h.startsWith("dorsal")) return "bib";
  if (h.startsWith("nome")) return "name";
  if (h.startsWith("equipa") || h.startsWith("clube")) return "club";
  if (h.startsWith("escal")) return "category";
  if (h.includes("bruto")) return "gun";
  if (h.includes("liquido")) return "chip";
  if (h.startsWith("tempo")) return "gun";
  return null;
}

export function parseProva(html: string): Hit[] {
  const root = parse(html);
  const table = root.querySelector("table");
  if (!table) return [];
  const cols = table.querySelectorAll("thead th").map((th) => col(th.text));
  const hits: Hit[] = [];
  for (const tr of table.querySelectorAll("tbody tr")) {
    const cells = tr.childNodes.filter((n) => "tagName" in n && /^(TD|TH)$/i.test((n as { tagName: string }).tagName));
    const rec: Record<string, string> = {};
    cells.forEach((c, i) => {
      const k = cols[i];
      if (k) rec[k] = c.textContent.trim();
    });
    if (!rec.name) continue;
    const gun = parseTimeMs(rec.gun);
    const chip = parseTimeMs(rec.chip);
    if (!gun && !chip) continue;
    const club = rec.club && rec.club !== "-" ? rec.club : null;
    hits.push({
      ...emptyHit(rec.name),
      bib: rec.bib || null,
      gender: genderFrom(null, rec.category),
      category: rec.category || null,
      club,
      position: toInt(rec.pos),
      positionCategory: toInt(rec.posCat),
      timeOfficialMs: gun,
      timeChipMs: chip,
    });
  }
  return hits;
}

/** Resultados de um nome numa prova (também serve para um link colado). */
export async function search(race: CatalogRace, name: string): Promise<Hit[]> {
  const url = `${race.url.split("?")[0]}?q=${encodeURIComponent(name)}`;
  return parseProva(await getText(url)).filter((h) => nameMatches(name, h.name));
}

export function matchesUrl(url: string): boolean {
  return /xistarca\.pt\/historico\/\d+-/.test(url);
}
