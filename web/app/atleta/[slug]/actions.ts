"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { getAthlete } from "@/lib/queries";
import { isAdmin } from "@/lib/records";

/** Retira do perfil as provas marcadas. Só o dono do perfil (ou um admin) o pode fazer.
 *  O resultado é apagado: no ChipRun só fica guardado o que um atleta confirma como seu. */
export async function removeResults(form: FormData) {
  const slug = String(form.get("slug") ?? "");
  const user = await currentUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(`/atleta/${slug}?editar=1#resultados`)}`);
  const athlete = await getAthlete(slug);
  if (!athlete) notFound();
  if (athlete!.user_id !== user!.id && !isAdmin(user)) notFound();

  const ids = form.getAll("r").map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
  if (ids.length === 0) redirect(`/atleta/${slug}?editar=1&erro=nada#resultados`);

  const removed = await sql`DELETE FROM result WHERE athlete_id = ${athlete!.id} AND id = ANY(${ids}::bigint[]) RETURNING id`;
  revalidatePath(`/atleta/${slug}`);
  redirect(`/atleta/${slug}?retiradas=${removed.length}#resultados`);
}
