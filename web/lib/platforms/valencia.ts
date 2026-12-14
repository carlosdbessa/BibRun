// Maratona e Meia Maratona de Valência: formulário público "Search" (por apelido) em resultados.valenciaciudaddelrunning.com.
// 1 POST por prova; a resposta traz todas as linhas (tabela #tabModulos). Nomes vêm como "Apelidos, Nome".
import { parse } from "node-html-parser";
import { emptyHit, genderFrom, getText, nameMatches, parseTimeMs, stripAccents, toInt, type CatalogRace, type Hit } from "./common";
import { searchTerm } from "./aspxgrid";

const norm = (s: string) => stripAccents(s).toLowerCase().replace(/\s+/g, " ").trim();

/** Categoria "M-SENIOR" / "F-M40" / "W35": a letra inicial indica o género. */
export function genderFromCategory(cat: string | null): "M" | "F" | null {
  const m = (cat ?? "").trim().toUpperCase().match(/^([MFW])(?:[-\s]|\d)/);
  if (!m) return genderFrom(null, cat);
  return m[1] === "M" ? "M" : "F";
}

export function parseValencia(html: string): Hit[] {
  const table = parse(html).querySelector("#tabModulos");
  if (!table) return [];
  const heads = table.querySelectorAll("th").map((th) => norm(th.text));
  const col = (...keys: string[]) => heads.findIndex((h) => keys.some((k) => h.startsWith(k)));
  const c = {
    pos: col("official pos", "pos. oficial", "puesto"), bib: col("race number", "dorsal"), pc: col("place cat", "puesto cat"),
    name: col("name", "nombre"), off: col("official time", "tiempo oficial"), real: col("real time", "tiempo real"),
    cat: col("category", "categoria"), club: col("club"),
  };
  const out: Hit[] = [];
  for (const tr of table.querySelectorAll("tbody tr")) {
    const tds = tr.querySelectorAll("td");
    const get = (i: number) => (i >= 0 && tds[i] ? tds[i].text.replace(/\s+/g, " ").trim() : "");
    const name = get(c.name);
    if (!name || tds.length < 4) continue;
    const cat = get(c.cat) || null;
    const club = get(c.club);
    out.push({
      ...emptyHit(name),
      bib: get(c.bib) || null,
      gender: genderFromCategory(cat),
      category: cat,
      club: club && !/sin club|no club|independiente/i.test(club) ? club : null,
      position: toInt(get(c.pos)),
      positionCategory: toInt(get(c.pc)),
      timeOfficialMs: parseTimeMs(get(c.off)),
      timeChipMs: parseTimeMs(get(c.real)),
    });
  }
  return out.filter((h) => h.timeOfficialMs || h.timeChipMs);
}

export async function search(race: CatalogRace, name: string): Promise<Hit[]> {
  const term = searchTerm(name);
  if (term.length < 3) return [];
  const html = await getText(race.url, {
    method: "POST",
    body: new URLSearchParams({ txtdorsal: "", txtapellidos: term, bBuscar: "Search" }).toString(),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  }, 0);
  return parseValencia(html).filter((h) => nameMatches(name, h.name));
}
