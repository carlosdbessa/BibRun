"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { ENVS, EVENTS, isAdmin, parseTime } from "@/lib/records";

async function requireAdmin() {
  const user = await currentUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent("/admin/recordes")}`);
  if (!isAdmin(user)) notFound();
  return user!;
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Cria ou altera um recorde. Se já houver recorde para o mesmo sexo/distância/tipo e "historico" estiver marcado,
 *  a marca anterior passa para national_record_history (recorde batido); sem a marca, é só uma correção. */
export async function saveRecord(form: FormData) {
  const user = await requireAdmin();
  const id = Number(str(form, "id")) || null;
  const from = str(form, "de") === "recordes" ? "de=recordes&" : "";
  const back = (erro: string) => redirect(`/admin/recordes?${from}${id ? `editar=${id}&` : "novo=1&"}erro=${erro}#form`);

  const sex = str(form, "sex");
  const event = str(form, "event");
  const env = str(form, "env");
  const athlete = str(form, "athlete");
  const markIn = str(form, "mark");
  const date = str(form, "record_date");
  const source = str(form, "source_url");

  if (!["M", "F"].includes(sex) || !EVENTS.some((e) => e.key === event) || !ENVS.some((e) => e.key === env)) back("campos");
  if (!athlete || !markIn) back("campos");
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) back("data");
  if (source && !/^https?:\/\//i.test(source)) back("fonte");

  let mark_ms: number | null = null;
  let mark_m: number | null = null;
  if (event === "hora") {
    mark_m = Number(markIn.replace(/[^\d]/g, "")) || null;
    if (!mark_m) back("marca");
  } else {
    mark_ms = parseTime(markIn);
    if (!mark_ms) back("marca");
  }

  const row = {
    sex, event, env, mark_ms, mark_m, athlete,
    record_date: date || null,
    place: str(form, "place") || null,
    competition: str(form, "competition") || null,
    source_url: source || null,
    updated_by: user.email,
  };
  const keepHistory = form.get("historico") === "on";

  try {
    await sql.begin(async (tx) => {
      // O recorde que vai ser substituído: o que estamos a editar, ou o que já existe para esta combinação.
      const [current] = id
        ? await tx`SELECT * FROM national_record WHERE id = ${id} FOR UPDATE`
        : await tx`SELECT * FROM national_record WHERE sex = ${sex} AND event = ${event} AND env = ${env} FOR UPDATE`;
      if (current && keepHistory) {
        await tx`
          INSERT INTO national_record_history
            (record_id, sex, event, env, mark_ms, mark_m, athlete, record_date, place, competition, source_url, replaced_by)
          VALUES (${current.id}, ${current.sex}, ${current.event}, ${current.env}, ${current.mark_ms}, ${current.mark_m},
                  ${current.athlete}, ${current.record_date}, ${current.place}, ${current.competition}, ${current.source_url}, ${user.email})`;
      }
      if (current) {
        await tx`UPDATE national_record SET ${tx(row)}, updated_at = now() WHERE id = ${current.id}`;
      } else {
        await tx`INSERT INTO national_record ${tx(row)}`;
      }
    });
  } catch (e) {
    // Mudar sexo/distância/tipo para uma combinação que já tem recorde.
    if ((e as { code?: string }).code === "23505") back("duplicado");
    throw e;
  }

  revalidatePath("/recordes");
  revalidatePath("/admin/recordes");
  if (str(form, "de") === "recordes") redirect(`/recordes?s=${sex}&ok=1`);
  redirect(`/admin/recordes?ok=${keepHistory ? "batido" : "guardado"}`);
}

export async function deleteRecord(form: FormData) {
  await requireAdmin();
  const id = Number(str(form, "id"));
  if (!id || form.get("confirmar") !== "on") redirect(`/admin/recordes?editar=${id}&erro=confirmar#form`);
  await sql`DELETE FROM national_record WHERE id = ${id}`;
  revalidatePath("/recordes");
  revalidatePath("/admin/recordes");
  redirect("/admin/recordes?ok=apagado");
}
