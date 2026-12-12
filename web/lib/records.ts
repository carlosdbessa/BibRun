// Recordes nacionais de Portugal (tabela national_record). Lidos pela página /recordes e editados em /admin/recordes.
import { sql } from "./db";
import type { CurrentUser } from "./auth";

export type Sex = "M" | "F";
export type Env = "ar_livre" | "coberta" | "estrada";

/** Distâncias conhecidas, pela ordem em que aparecem. "hora" mede metros em vez de tempo. */
export const EVENTS = [
  { key: "400", label: "400 m", kind: "pista" },
  { key: "800", label: "800 m", kind: "pista" },
  { key: "1500", label: "1500 m", kind: "pista" },
  { key: "milha", label: "Milha", kind: "pista" },
  { key: "2000", label: "2000 m", kind: "pista" },
  { key: "3000", label: "3000 m", kind: "pista" },
  { key: "5000", label: "5000 m", kind: "pista" },
  { key: "10000", label: "10 000 m", kind: "pista" },
  { key: "hora", label: "1 hora", kind: "pista" },
  { key: "5k", label: "5 km", kind: "estrada" },
  { key: "10k", label: "10 km", kind: "estrada" },
  { key: "15k", label: "15 km", kind: "estrada" },
  { key: "meia", label: "Meia maratona", kind: "estrada" },
  { key: "maratona", label: "Maratona", kind: "estrada" },
] as const;

export const ENVS: { key: Env; label: string }[] = [
  { key: "ar_livre", label: "Pista ar livre" },
  { key: "coberta", label: "Pista coberta" },
  { key: "estrada", label: "Estrada" },
];

export const SEXES: { key: Sex; label: string }[] = [
  { key: "M", label: "Masculinos" },
  { key: "F", label: "Femininos" },
];

export function eventLabel(key: string): string {
  return EVENTS.find((e) => e.key === key)?.label ?? key;
}
export function envLabel(key: string): string {
  return ENVS.find((e) => e.key === key)?.label ?? key;
}

export type NationalRecord = {
  id: number;
  sex: Sex;
  event: string;
  env: Env;
  mark_ms: number | null;
  mark_m: number | null;
  athlete: string;
  record_date: Date | null;
  place: string | null;
  competition: string | null;
  source_url: string | null;
  updated_at: Date;
  updated_by: string | null;
};

export async function listRecords(sex?: Sex): Promise<NationalRecord[]> {
  return sex
    ? sql<NationalRecord[]>`SELECT * FROM national_record WHERE sex = ${sex}`
    : sql<NationalRecord[]>`SELECT * FROM national_record`;
}

export async function getRecord(id: number): Promise<NationalRecord | null> {
  const [r] = await sql<NationalRecord[]>`SELECT * FROM national_record WHERE id = ${id}`;
  return r ?? null;
}

export async function lastUpdate(): Promise<Date | null> {
  const [r] = await sql<{ max: Date | null }[]>`SELECT max(updated_at) AS max FROM national_record`;
  return r?.max ?? null;
}

export async function recordHistory(limit = 30) {
  return sql<(Omit<NationalRecord, "updated_at" | "updated_by"> & { replaced_at: Date })[]>`
    SELECT id, sex, event, env, mark_ms, mark_m, athlete, record_date, place, competition, source_url, replaced_at
    FROM national_record_history ORDER BY replaced_at DESC LIMIT ${limit}`;
}

/** Ordena por distância (ordem de EVENTS) e depois por tipo de prova. */
export function sortRecords<T extends { event: string; env: string }>(list: T[]): T[] {
  const ev = (k: string) => {
    const i = EVENTS.findIndex((e) => e.key === k);
    return i < 0 ? 999 : i;
  };
  const en = (k: string) => ENVS.findIndex((e) => e.key === k);
  return [...list].sort((a, b) => ev(a.event) - ev(b.event) || en(a.env) - en(b.env));
}

/** Marca para mostrar: centésimos só quando existem (pista); "20 942 m" na hora. */
export function formatMark(r: { mark_ms: number | null; mark_m: number | null }): string {
  if (r.mark_m != null) return `${r.mark_m.toLocaleString("pt-PT")} m`;
  const ms = r.mark_ms ?? 0;
  const cs = Math.round((ms % 1000) / 10);
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  const frac = cs ? `.${String(cs).padStart(2, "0")}` : "";
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${ss}${frac}`;
  if (m > 0) return `${m}:${ss}${frac}`;
  return `${s}${frac}`;
}

/** Marca escrita na forma habitual → milissegundos. Aceita "2:06:36", "13:02.86", "1:43,86", "52.19". */
export function parseTime(input: string): number | null {
  const t = input.trim().replace(",", ".");
  const m = t.match(/^(?:(\d+):)?(?:(\d{1,2}):)?(\d{1,2})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  // Com dois ":" o primeiro grupo são horas; com um ":" são minutos.
  const [, a, b, sec, frac] = m;
  const hours = a != null && b != null ? Number(a) : 0;
  const mins = a != null && b != null ? Number(b) : a != null ? Number(a) : 0;
  const s = Number(sec);
  if (s >= 60 || (a != null && b != null && mins >= 60)) return null;
  const cs = frac ? Number(frac.padEnd(2, "0")) : 0;
  const ms = ((hours * 60 + mins) * 60 + s) * 1000 + cs * 10;
  return ms > 0 ? ms : null;
}

/** Contas com acesso à área de admin: emails separados por vírgulas na variável ADMIN_EMAILS. */
export function isAdmin(user: CurrentUser | null): boolean {
  if (!user?.email) return false;
  const list = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(user.email.toLowerCase());
}
