export function formatMs(ms: number | null | undefined): string {
  if (ms == null) return "—";
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}

export function formatDate(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString("pt-PT", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function pace(ms: number | null | undefined, distanceM: number): string {
  if (ms == null || !distanceM) return "—";
  const secPerKm = ms / 1000 / (distanceM / 1000);
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m}:${String(s === 60 ? 0 : s).padStart(2, "0")}/km`;
}

export const DISTANCE_LABEL: Record<string, string> = {
  "5K": "5 km",
  "10K": "10 km",
  "15K": "15 km",
  HALF: "Meia maratona",
  MARATHON: "Maratona",
  OTHER: "Outra",
};

export const DISTANCE_ORDER = ["5K", "10K", "15K", "HALF", "MARATHON"];

export const HOMOLOGATION: Record<string, { label: string; cls: string }> = {
  wa_label: { label: "Label World Athletics", cls: "badge badge-gold" },
  fpa: { label: "Homologada FPA", cls: "badge badge-green" },
  nao_homologada: { label: "Não homologada", cls: "badge badge-amber" },
  desconhecido: { label: "Homologação por confirmar", cls: "badge badge-grey" },
};

export const TRUST: Record<string, { label: string; cls: string }> = {
  verificado: { label: "Verificado", cls: "badge badge-green" },
  confirmado: { label: "Confirmado", cls: "badge badge-blue" },
  declarado: { label: "Declarado", cls: "badge badge-grey" },
};
