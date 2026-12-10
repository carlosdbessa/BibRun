// Tokens assinados: a página de resultados da pesquisa envia, para cada prova encontrada, um token
// com os dados do resultado. Ao gravar, só aceitamos tokens assinados pelo servidor (o browser não
// consegue inventar ou alterar tempos).
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import type { Hit } from "./platforms/common";

function secret(): string {
  const s = process.env.BIBRUN_SECRET ?? process.env.DATABASE_URL ?? "";
  if (!s) throw new Error("Definir BIBRUN_SECRET");
  return createHash("sha256").update(`bibrun:${s}`).digest("hex");
}

export type ClaimPayload = { c: number; q: string; h: Hit; t: number };

export function signClaim(p: ClaimPayload): string {
  const body = Buffer.from(JSON.stringify(p)).toString("base64url");
  const mac = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function verifyClaim(token: string, maxAgeMs = 2 * 60 * 60 * 1000): ClaimPayload | null {
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const p = JSON.parse(Buffer.from(body, "base64url").toString()) as ClaimPayload;
  if (Date.now() - p.t > maxAgeMs) return null;
  return p;
}
