"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { addCatalogRace, saveClaims } from "@/lib/catalog";
import { verifyClaim } from "@/lib/claim";
import { detectLink } from "@/lib/platforms";
import { currentUser } from "@/lib/auth";

async function requireUser(back: string) {
  const user = await currentUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(back)}`);
  return user!;
}

export async function saveSelected(formData: FormData) {
  const name = String(formData.get("nome") ?? "").trim();
  const user = await requireUser(`/procurar?nome=${encodeURIComponent(name)}`);
  const claims = formData
    .getAll("h")
    .map((t) => verifyClaim(String(t)))
    .filter((p): p is NonNullable<typeof p> => p !== null);
  if (!name || claims.length === 0) redirect(`/procurar?nome=${encodeURIComponent(name)}&erro=nada`);
  const out = await saveClaims(user.id, name, claims.map((p) => ({ c: p.c, h: p.h })));
  revalidatePath(`/atleta/${out.slug}`);
  redirect(`/atleta/${out.slug}?novo=${out.saved}${out.taken ? `&ocupadas=${out.taken}` : ""}`);
}

export async function addLink(formData: FormData) {
  const name = String(formData.get("nome") ?? "").trim();
  const link = String(formData.get("link") ?? "").trim();
  await requireUser(`/procurar?nome=${encodeURIComponent(name)}#link`);
  const back = (erro: string) => redirect(`/procurar?nome=${encodeURIComponent(name)}&erro=${erro}#link`);
  const det = detectLink(link);
  if (!det) back("link");
  const eventName = String(formData.get("prova") ?? "").trim();
  const date = String(formData.get("data") ?? "").trim();
  const distance = Number(formData.get("distancia") === "outra" ? formData.get("distancia_m") : formData.get("distancia"));
  if (!eventName || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !(distance > 0)) back("campos");
  const id = await addCatalogRace({
    platform: det!.platform, url: det!.url, params: det!.params, event_name: eventName, event_date: date,
    city: String(formData.get("cidade") ?? "").trim() || null,
    race_name: String(formData.get("distancia_nome") ?? "").trim() || `${(distance / 1000).toLocaleString("pt-PT")} km`,
    distance_m: distance,
  });
  redirect(`/procurar?nome=${encodeURIComponent(name)}&so=${id}`);
}
