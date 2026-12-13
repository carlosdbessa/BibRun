// Formulários ASP.NET de "Diplomas e Resultados" (ex.: Alegro Meia Maratona de Setúbal).
// A página tem um formulário público de pesquisa por nome; a resposta é uma tabela "myGridView".
// 1 GET (para obter o estado do formulário) + 1 POST com o apelido; filtramos o nome completo do nosso lado.
import { parse } from "node-html-parser";
import { emptyHit, genderFrom, getText, nameMatches, normName, parseTimeMs, toInt, type CatalogRace, type Hit } from "./common";

const FIELDS = ["__VIEWSTATE", "__VIEWSTATEGENERATOR", "__EVENTVALIDATION"] as const;

export function formState(html: string): Record<string, string> {
  const root = parse(html);
  const out: Record<string, string> = {};
  for (const f of FIELDS) out[f] = root.querySelector(`input[name="${f}"]`)?.getAttribute("value") ?? "";
  return out;
}

export function parseGrid(html: string, pageUrl: string): Hit[] {
  const root = parse(html);
  const grid = root.querySelector("#myGridView");
  if (!grid) return [];
  const out: Hit[] = [];
  for (const tr of grid.querySelectorAll("tr")) {
    const get = (k: string) => tr.querySelector(`span[id^="myGridView_lbl${k}_"]`)?.text.trim() ?? "";
    const name = get("NomeDorsal");
    if (!name) continue;
    const cat = get("Escalao") || null;
    const href = tr.querySelector("a[href*='diploma']")?.getAttribute("href");
    out.push({
      ...emptyHit(name.replace(/\s+/g, " ")),
      bib: get("Dorsal") || null,
      gender: genderFrom(get("Sexo"), cat),
      category: cat,
      club: get("Clube") || null,
      position: toInt(get("Lugar")),
      positionCategory: toInt(get("LugarEscalao")),
      timeOfficialMs: parseTimeMs(get("TempoFinal")),
      timeChipMs: parseTimeMs(get("TempoFinalChip")),
      certificateUrl: href ? new URL(href, pageUrl).toString() : null,
    });
  }
  return out.filter((h) => h.timeOfficialMs || h.timeChipMs);
}

/** Termo enviado ao formulário: o apelido (a pesquisa do site é por texto contido no nome). */
export function searchTerm(name: string): string {
  const words = normName(name).split(" ").filter((w) => w.length > 1);
  return words[words.length - 1] ?? "";
}

const MAX_PAGES = 10;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Há página seguinte na tabela (paginação ASP.NET: __doPostBack('myGridView','Page$N'))? */
export function hasPage(html: string, n: number): boolean {
  return html.includes(`Page$${n}`);
}

export async function search(race: CatalogRace, name: string): Promise<Hit[]> {
  const term = searchTerm(name);
  if (term.length < 3) return [];
  const fields = { txtKeyNome: term, txtKeyDorsal: "", txtKeyEscalao: "0", txtKeySexo: "seleccione" };
  const post = (state: string, target: string, arg: string) =>
    getText(race.url, {
      method: "POST",
      body: new URLSearchParams({ __EVENTTARGET: target, __EVENTARGUMENT: arg, ...formState(state), ...fields }).toString(),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }, 0);

  let html = await post(await getText(race.url, {}, 0), "btnSearch", "");
  const hits = parseGrid(html, race.url);
  // Apelidos comuns dão várias páginas de 20; segue a paginação (1 pedido por segundo).
  for (let n = 2; n <= MAX_PAGES && hasPage(html, n); n++) {
    await sleep(1000);
    html = await post(html, "myGridView", `Page$${n}`);
    hits.push(...parseGrid(html, race.url));
  }
  return hits.filter((h) => nameMatches(name, h.name));
}
