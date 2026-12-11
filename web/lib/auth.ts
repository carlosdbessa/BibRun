// Autenticação com Supabase Auth (link mágico por email). A sessão vive em cookies, geridos pelo @supabase/ssr.
// A base de dados continua a ser acedida pelo servidor (lib/db.ts); o Supabase Auth só diz quem é o utilizador.
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { sql } from "./db";

export const authConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Chamado a partir de um Server Component: o proxy trata da renovação dos cookies.
        }
      },
    },
  });
}

export type CurrentUser = { id: string; email: string | null };

/** Utilizador com sessão válida (validada no Supabase), ou null. */
export async function currentUser(): Promise<CurrentUser | null> {
  if (!authConfigured) return null;
  const { data } = await (await supabaseServer()).auth.getUser();
  return data.user ? { id: data.user.id, email: data.user.email ?? null } : null;
}

/** Perfil de atleta ligado à conta, se já existir. */
export async function athleteOfUser(userId: string) {
  const [a] = await sql<{ id: number; slug: string; display_name: string }[]>`
    SELECT id, slug, display_name FROM athlete WHERE user_id = ${userId}`;
  return a ?? null;
}

/** Só caminhos internos, para o "next" depois de entrar (evita redirecionar para fora do site). */
export function safeNext(next: string | null | undefined, fallback = "/procurar"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}
