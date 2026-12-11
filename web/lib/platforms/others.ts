// Restantes plataformas. As que não têm pesquisa por nome devolvem a classificação inteira:
// filtramos o nome aqui e descartamos o resto (nada é guardado). A resposta fica em cache 1 dia
// e é partilhada entre pesquisas, para não repetir pedidos à plataforma.
import { parse } from "node-html-parser";
import {
  emptyHit, genderFrom, getJson, getText, nameMatches, parseTimeMs, toInt, type CatalogRace, type Hit,
} from "./common";

// ---------------- Recorde Pessoal (pesquisa por nome dentro da prova: ?pesquisa=) ----------------
export function parseRecordePessoal(html: string): Hit[] {
  const root = parse(html);
  const table = root.querySelector("table.tablesaw") ?? root.querySelector("table");
  if (!table) return [];
  const hits: Hit[] = [];
  for (const tr of table.querySelectorAll("tr")) {
    const tds = tr.querySelectorAll("td");
    if (tds.length < 4) continue;
    const spans = tds[1].querySelectorAll(".nome span");
    const nameSpan = spans.find((s) => !(s.getAttribute("class") ?? "").includes("escalao"));
    const escSpan = spans.find((s) => (s.getAttribute("class") ?? "").includes("escalao"));
    const name = (nameSpan?.text ?? tds[1].text).trim();
    const esc = escSpan?.text.trim() ?? "";
    const m = esc.match(/^\s*(\d+)\s*-\s*(.+)$/);
    const cat = m ? m[2].trim() : esc || null;
    const gun = parseTimeMs(tds[3].text);
    if (!name || !gun) continue;
    hits.push({
      ...emptyHit(name), gender: genderFrom(null, cat), category: cat, club: tds[2].text.trim() || null,
      position: toInt(tds[0].text), positionCategory: m ? Number(m[1]) : null, timeOfficialMs: gun,
    });
  }
  return hits;
}

async function recordepessoal(race: CatalogRace, name: string): Promise<Hit[]> {
  const cls = new URL(race.url).searchParams.get("class") ?? String(race.params.class ?? "");
  const q = new URLSearchParams({ class: cls, pagina: "1", paginacao: "100", pesquisa: name });
  const html = await getText(`https://www.recordepessoal.pt/resultados?${q}`);
  return parseRecordePessoal(html).filter((h) => nameMatches(name, h.name));
}

// ---------------- Timingsense / Sportmaniacs (Xistarca, ...) ----------------
type TsParticipant = {
  id?: number; name?: string; fullName?: string; gender?: string; dorsal?: number | string; category?: string;
  team?: string; status?: string; rankings?: Record<string, { time?: number; net?: number; pos?: number; posGen?: number; posCat?: number }>;
};

export function parseTimingsense(list: TsParticipant[], raceKey: string): Hit[] {
  const hits: Hit[] = [];
  for (const p of list) {
    if (p.status !== "finished") continue;
    const rk = p.rankings?.[raceKey] ?? Object.values(p.rankings ?? {})[0];
    if (!rk || !(rk.time || rk.net)) continue;
    hits.push({
      ...emptyHit((p.fullName ?? p.name ?? "").trim()), // birthdate e restantes campos pessoais ficam de fora
      bib: p.dorsal != null ? String(p.dorsal) : null, gender: genderFrom(p.gender), category: p.category?.trim() || null,
      club: p.team?.trim() || null, position: rk.pos ?? null, positionGender: rk.posGen ?? null, positionCategory: rk.posCat ?? null,
      timeOfficialMs: rk.time ?? null, timeChipMs: rk.net ?? null, sourceRef: p.id != null ? String(p.id) : null,
    });
  }
  return hits;
}

async function timingsense(race: CatalogRace, name: string): Promise<Hit[]> {
  const comp = String(race.params.competition);
  const key = String(race.params.race);
  const list = await getJson<TsParticipant[]>(
    `https://rankings-storage.timingsense.cloud/prod/competitions/${comp}/${encodeURIComponent(key)}/participants.json`,
  );
  return parseTimingsense(list, key).filter((h) => nameMatches(name, h.name));
}

// ---------------- EventSport ----------------
type EsRow = {
  dorsal?: string; id?: number; team?: string; name?: string; surname?: string; gender?: string; time?: string;
  time_official?: string; cat?: string; mnumpos?: number; pos_cat?: number; pos_gender?: number;
};

export function parseEventsport(rows: EsRow[]): Hit[] {
  return rows
    .map((r) => {
      const name = [r.name, r.surname].filter(Boolean).join(" ").trim();
      // Nos dados observados 'time_official' <= 'time': time = pistola, time_official = chip. Data de nascimento ignorada.
      const gun = parseTimeMs(r.time);
      const chip = parseTimeMs(r.time_official);
      return {
        ...emptyHit(name), bib: r.dorsal?.trim() || null, gender: genderFrom(r.gender, r.cat), category: r.cat?.trim() || null,
        club: r.team?.trim() || null, position: toInt(r.mnumpos), positionGender: toInt(r.pos_gender),
        positionCategory: toInt(r.pos_cat), timeOfficialMs: gun, timeChipMs: chip, sourceRef: r.id != null ? String(r.id) : null,
      };
    })
    .filter((h) => h.name && (h.timeOfficialMs || h.timeChipMs));
}

async function eventsport(race: CatalogRace, name: string): Promise<Hit[]> {
  const base = race.url.replace(/\/$/, "");
  const raceId = String(race.params.race_id ?? 1);
  const checkpoint = race.params.checkpoint_id != null ? String(race.params.checkpoint_id) : await eventsportFinalCheckpoint(base);
  const q = new URLSearchParams({
    race_id: raceId, checkpoint_id: checkpoint,
    full_category: "", category_id: "0", gender_id: "0", option: "",
  });
  const text = await getText(`${base}/default/app/rankinglist?${q}`);
  return parseEventsport(eventsportRows(text)).filter((h) => nameMatches(name, h.name));
}

/** O ponto de controlo da chegada é a última opção do segundo seletor da página (o 2 pode ser um intermédio). */
export function eventsportCheckpointFromPage(html: string): string | null {
  const selects = parse(html).querySelectorAll("select");
  const opts = selects[1]?.querySelectorAll("option") ?? [];
  return opts.length ? (opts[opts.length - 1].getAttribute("value") ?? null) : null;
}

async function eventsportFinalCheckpoint(base: string): Promise<string> {
  return eventsportCheckpointFromPage(await getText(`${base}/`)) ?? "2";
}

/**
 * Resposta do rankinglist. Formato atual (dez/2026): HTML com <label id="rk_html_list">[...JSON...]</label>
 * e <label id="rk_desqualified">ids,...</label>. Formato antigo: o array JSON solto (às vezes com lixo antes).
 * Os desclassificados ficam de fora.
 */
export function eventsportRows(text: string): EsRow[] {
  const label = (id: string) => {
    const m = text.match(new RegExp(`<label[^>]*id=["']${id}["'][^>]*>([\\s\\S]*?)</label>`, "i"));
    return m ? decodeEntities(m[1]) : null;
  };
  const list = label("rk_html_list");
  if (list != null) {
    const rows = JSON.parse(list.trim() || "[]") as EsRow[];
    const dq = new Set((label("rk_desqualified") ?? "").split(",").map((x) => x.trim()).filter(Boolean));
    return rows.filter((r) => !(r.id != null && dq.has(String(r.id))));
  }
  const start = text.search(/[[{]/);
  return JSON.parse(start > 0 ? text.slice(start) : text) as EsRow[];
}

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");
}

// ---------------- SincTime (lista RaceResult) ----------------
type RrPayload = { DataFields?: string[]; Data?: unknown };

export function parseSinctime(p: RrPayload, contest?: string): Hit[] {
  const fields = (p.DataFields ?? []).map((f) => f.toUpperCase());
  const idx = (pred: (f: string) => boolean) => fields.findIndex(pred);
  const c = {
    bib: idx((f) => f === "BIB"), pos: idx((f) => f.includes("OVERALLRANK")), pg: idx((f) => f.includes("GENDERRANK")),
    pc: idx((f) => f.includes("AGEGROUPRANK")), name: idx((f) => ["DISPLAYNAME", "FLNAME", "LFNAME", "NAME"].includes(f)),
    club: idx((f) => f === "CLUB" || f === "TEAM"), cat: idx((f) => f.startsWith("AGEGROUP") && !f.includes("RANK")),
    gun: idx((f) => f.startsWith("FINISH.") && !/CHIP|NET/.test(f)), chip: idx((f) => f.startsWith("FINISH.") && /CHIP|NET/.test(f)),
  };
  const out: Hit[] = [];
  const walk = (node: unknown, path: string[]) => {
    if (Array.isArray(node)) {
      if (node.every((x) => Array.isArray(x) && !Array.isArray(x[0]))) {
        for (const row of node as unknown[][]) {
          if (contest && path[0]?.toLowerCase() !== contest.toLowerCase()) continue;
          const get = (i: number) => (i >= 0 && row[i] != null ? String(row[i]).trim() : "");
          const gun = parseTimeMs(get(c.gun));
          const chip = parseTimeMs(get(c.chip));
          if (!get(c.name) || !(gun || chip)) continue;
          const cat = get(c.cat) || null;
          const g = path.map((l) => genderFrom(l)).find(Boolean) ?? genderFrom(null, cat);
          out.push({
            ...emptyHit(get(c.name)), bib: get(c.bib) || null, gender: g ?? null, category: cat, club: get(c.club) || null,
            position: toInt(get(c.pos)), positionGender: toInt(get(c.pg)), positionCategory: toInt(get(c.pc)),
            timeOfficialMs: gun, timeChipMs: chip,
          });
        }
      } else node.forEach((x) => walk(x, path));
    } else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) walk(v, [...path, k.replace(/^#\d+_/, "").trim()]);
    }
  };
  walk(p.Data, []);
  return out;
}

async function sinctime(race: CatalogRace, name: string): Promise<Hit[]> {
  const id = String(race.params.event);
  const payload = await getJson<RrPayload>(`https://www.sinctime.com/api/live/results/${id}`);
  return parseSinctime(payload, race.params.contest ? String(race.params.contest) : undefined).filter((h) =>
    nameMatches(name, h.name),
  );
}

export const SEARCHERS: Record<string, (race: CatalogRace, name: string) => Promise<Hit[]>> = {
  recordepessoal,
  timingsense,
  eventsport,
  sinctime,
};
