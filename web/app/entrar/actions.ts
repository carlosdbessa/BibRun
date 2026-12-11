"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authConfigured, safeNext, supabaseServer } from "@/lib/auth";

async function origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function sendLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const next = safeNext(String(formData.get("next") ?? ""));
  const back = (q: string) => redirect(`/entrar?${q}&next=${encodeURIComponent(next)}`);
  if (!authConfigured) back("erro=config");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back("erro=email");

  const { error } = await (await supabaseServer()).auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: true },
  });
  if (error) back(error.status === 429 ? "erro=limite" : "erro=envio");
  back(`enviado=${encodeURIComponent(email)}`);
}

export async function signOut() {
  if (authConfigured) await (await supabaseServer()).auth.signOut();
  redirect("/");
}
