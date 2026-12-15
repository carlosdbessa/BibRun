// Tipos e utilitários partilhados pela pesquisa a pedido.

export type Hit = {
  name: string;
  bib: string | null;
  gender: "M" | "F" | null;
  category: string | null;
  club: string | null;
  position: number | null;
  positionGender: number | null;
  positionCategory: number | null;
  timeOfficialMs: number | null;
  timeChipMs: number | null;
  certificateUrl: string | null;
  sourceRef: string | null;
};

export type CatalogRace = {
  id: number;
  platform: string;
  url: string;
  params: Record<string, string | number>;
  series_name: string | null;
  event_name: string;
  event_date: Date | string | null;
  city: string | null;
  race_name: string;
  distance_m: number;
  surface: string;
  homologation: string;
};

export const USER_AGENT = `ChipRun/0.1 (pesquisa a pedido de um atleta; contacto: ${
  process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "-"
})`;

/** Pedido a uma plataforma: identificado, com timeout e cache partilhada (1 dia). */
export async function getText(url: string, init: RequestInit = {}, revalidate = 86400): Promise<string> {
  const res = await fetch(url, {
    ...init,
    headers: { "User-Agent": USER_AGENT, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(12000),
    next: { revalidate },
  } as RequestInit);
  if (!res.ok) throw new Error(`${res.status} em ${url}`);
  return decodeBody(await res.arrayBuffer(), res.headers.get("content-type"));
}

/**
 * Descodifica a resposta com o charset certo. Algumas plataformas (ex.: Setúbal) respondem em ISO-8859-1;
 * ler como UTF-8 estraga os acentos ("João" → "Jo�o") e o nome deixa de bater.
 */
export function decodeBody(buf: ArrayBuffer, contentType: string | null): string {
  let charset = contentType?.match(/charset=["']?([\w-]+)/i)?.[1]?.toLowerCase() ?? null;
  if (!charset) {
    const head = new TextDecoder("latin1").decode(buf.slice(0, 2048));
    charset = head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1]?.toLowerCase() ?? "utf-8";
  }
  try {
    return new TextDecoder(charset).decode(buf);
  } catch {
    return new TextDecoder("utf-8").decode(buf);
  }
}

export async function getJson<T = unknown>(url: string, init: RequestInit = {}, revalidate = 86400): Promise<T> {
  const t = await getText(url, init, revalidate);
  const start = t.search(/[[{]/);
  return JSON.parse(start > 0 ? t.slice(start) : t) as T;
}

export function stripAccents(s: string): string {
  return s.normalize("NFKD").replace(/[̀-ͯ]/g, "");
}

export function normName(s: string): string {
  return stripAccents(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9' -]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Todas as palavras pedidas aparecem no nome (ordem e acentos indiferentes). */
export function nameMatches(query: string, name: string): boolean {
  const want = normName(query).split(" ").filter((w) => w.length > 1);
  if (want.length === 0) return false;
  const have = new Set(normName(name.replace(",", " ")).split(" "));
  return want.every((w) => have.has(w));
}

export function displayName(name: string): string {
  const n = name.replace(/\s+/g, " ").trim();
  const letters = n.replace(/[ªº]/g, "");
  if (letters !== letters.toUpperCase() && letters !== letters.toLowerCase()) return n;
  const small = new Set(["da", "de", "do", "das", "dos", "e"]);
  return n
    .toLowerCase()
    .split(" ")
    .map((p, i) => (i > 0 && small.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}

export function slugify(s: string): string {
  return normName(s).replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function parseTimeMs(v: unknown): number | null {
  if (v == null) return null;
  const s = String(v).trim();
  const m = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/);
  if (!m) return null;
  const ms = ((Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + Number((m[4] ?? "0").padEnd(3, "0").slice(0, 3));
  return ms > 0 ? ms : null;
}

export function toInt(v: unknown): number | null {
  const s = String(v ?? "").trim().replace(/[.º]$/, "");
  return /^\d+$/.test(s) && Number(s) > 0 ? Number(s) : null;
}

export function genderFrom(v: unknown, category?: string | null): "M" | "F" | null {
  const s = stripAccents(String(v ?? "")).trim().toUpperCase();
  if (["M", "MASC", "MASCULINO", "MASCULINA", "MALE", "H"].includes(s)) return "M";
  if (["F", "FEM", "FEMININO", "FEMININA", "FEMALE"].includes(s)) return "F";
  const c = stripAccents(category ?? "").toUpperCase().trim();
  if (!c) return null;
  if (/\b(FEM|FEMININO|FEMALE)\b/.test(c)) return "F";
  if (/\b(MASC|MASCULINO|MALE)\b/.test(c)) return "M";
  const m = c.match(/(?:^|[\s\-_])([MF])\.?$/) || c.match(/^([MF])\d/) || c.match(/^([MF])[\s\-_]/);
  return m ? (m[1] as "M" | "F") : null;
}

export function emptyHit(name: string): Hit {
  return {
    name, bib: null, gender: null, category: null, club: null, position: null, positionGender: null,
    positionCategory: null, timeOfficialMs: null, timeChipMs: null, certificateUrl: null, sourceRef: null,
  };
}
