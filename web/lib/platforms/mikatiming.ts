// mika:timing (ex.: Maratona e Meia Maratona de Berlim): formulário público de pesquisa por apelido e nome próprio.
// 1 POST por edição. Cada linha traz "Apelido, Nome (NAC)"; guardamos só quem corre por Portugal (POR),
// como pedido, e o nome completo tem de bater do nosso lado.
import { parse } from "node-html-parser";
import { emptyHit, getText, nameMatches, normName, parseTimeMs, toInt, type CatalogRace, type Hit } from "./common";

const label = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** "W45" / "M50" / "WH" → género; "35" / "H" → desconhecido. */
export function mikaGender(ageGroup: string | null): "M" | "F" | null {
  const m = (ageGroup ?? "").trim().toUpperCase().match(/^([MW])(?:\d|H|$)/);
  return m ? (m[1] === "M" ? "M" : "F") : null;
}

export function parseMika(html: string): (Hit & { nation: string | null })[] {
  const out: (Hit & { nation: string | null })[] = [];
  for (const li of parse(html).querySelectorAll("li.list-group-item.row")) {
    if (li.classList.contains("list-group-header")) continue;
    const full = li.querySelector(".type-fullname")?.text.replace(/\s+/g, " ").trim() ?? "";
    if (!full) continue;
    const nat = full.match(/\(([A-Z]{3})\)\s*$/)?.[1] ?? null;
    const name = full.replace(/\s*\([A-Z]{3}\)\s*$/, "");
    const places = li.querySelectorAll(".type-place").map((p) => p.text.trim());
    // Os restantes campos têm um rótulo (.list-label); a ordem das colunas de tempo muda de ano para ano.
    const byLabel: Record<string, string> = {};
    for (const f of li.querySelectorAll(".list-field")) {
      const l = f.querySelector(".list-label");
      if (!l) continue;
      byLabel[label(l.text)] = f.text.replace(l.text, "").replace(/\s+/g, " ").trim();
    }
    const find = (re: RegExp) => Object.entries(byLabel).find(([k]) => re.test(k))?.[1] ?? "";
    const ageGroup = find(/age group|altersklasse/) || null;
    const club = find(/^club|verein/);
    out.push({
      ...emptyHit(name),
      nation: nat,
      bib: find(/bib|startnummer/) || null,
      gender: mikaGender(ageGroup),
      category: ageGroup,
      club: club && club !== "–" && club !== "-" ? club : null,
      position: toInt(places[0]),
      positionCategory: toInt(places[1]),
      timeOfficialMs: parseTimeMs(find(/brutto|gun/)),
      timeChipMs: parseTimeMs(find(/netto|finish|ziel/)),
    });
  }
  return out.filter((h) => h.timeOfficialMs || h.timeChipMs);
}

/** "Carlos Miguel Bessa" → nome próprio "carlos", apelido "bessa". */
export function splitName(name: string): { first: string; last: string } {
  const w = normName(name).split(" ").filter((x) => x.length > 1);
  return { first: w[0] ?? "", last: w[w.length - 1] ?? "" };
}

export async function search(race: CatalogRace, name: string): Promise<Hit[]> {
  const { first, last } = splitName(name);
  if (last.length < 3) return [];
  const base = race.url.endsWith("/") ? race.url : `${race.url}/`;
  const body = new URLSearchParams({
    lang: "EN_CAP", startpage: "start_responsive", startpage_type: "search", event: String(race.params.event ?? ""),
    "search[name]": last, "search[firstname]": first, "search[start_no]": "",
    num_results: "100", search_sort: "name", search_sort_order: "ASC", submit: "",
  });
  const html = await getText(`${base}?pid=search`, {
    method: "POST", body: body.toString(), headers: { "Content-Type": "application/x-www-form-urlencoded" },
  }, 0);
  const nation = race.params.nation ? String(race.params.nation) : null;
  return parseMika(html)
    .filter((h) => !nation || h.nation === nation)
    .filter((h) => nameMatches(name, h.name))
    .map(({ nation: _n, ...h }) => h);
}
