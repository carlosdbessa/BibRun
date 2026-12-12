import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import {
  ENVS, EVENTS, envLabel, eventLabel, formatMark, getRecord, isAdmin, listRecords, recordHistory, SEXES, sortRecords,
} from "@/lib/records";
import { deleteRecord, saveRecord } from "./actions";

export const metadata: Metadata = { title: "Admin · Recordes", robots: { index: false } };
export const dynamic = "force-dynamic";

const ERROS: Record<string, string> = {
  campos: "Preenche o sexo, a distância, o tipo de prova, a marca e o atleta.",
  marca: "Não percebi a marca. Escreve, por exemplo, 2:06:36, 13:02.86 ou 52.19 (na prova da hora, os metros).",
  data: "A data não é válida.",
  fonte: "O link da fonte tem de começar por http:// ou https://.",
  duplicado: "Já existe um recorde para esse sexo, distância e tipo de prova. Edita esse em vez de criar outro.",
  confirmar: "Para apagar, marca primeiro a caixa de confirmação.",
};
const OK: Record<string, string> = {
  batido: "Recorde atualizado. A marca anterior ficou no histórico.",
  guardado: "Recorde guardado.",
  apagado: "Recorde apagado.",
};

type SP = { editar?: string; novo?: string; erro?: string; ok?: string; sex?: string; event?: string; env?: string; de?: string };

export default async function AdminRecordes({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await currentUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent("/admin/recordes")}`);
  if (!isAdmin(user)) notFound();

  const sp = await searchParams;
  const editId = Number(sp.editar) || null;
  const [records, history, editing] = await Promise.all([
    listRecords(), recordHistory(), editId ? getRecord(editId) : Promise.resolve(null),
  ]);
  const showForm = Boolean(editing || sp.novo);

  return (
    <section>
      <div className="records-head">
        <div>
          <h1>Recordes nacionais · admin</h1>
          <p className="muted">Entraste como {user!.email}. <Link href="/recordes">Ver a página pública</Link></p>
        </div>
        {!showForm && <Link className="btn" href="/admin/recordes?novo=1#form">Novo recorde</Link>}
      </div>

      {sp.ok && OK[sp.ok] && <p className="notice ok">{OK[sp.ok]}</p>}

      {showForm && (
        <div id="form" className="card admin-form">
          <h2>{editing ? `Editar: ${eventLabel(editing.event)} · ${envLabel(editing.env)} · ${editing.sex === "M" ? "Masculinos" : "Femininos"}` : "Novo recorde"}</h2>
          {sp.erro && ERROS[sp.erro] && <p className="notice error">{ERROS[sp.erro]}</p>}
          <form action={saveRecord} className="linkform">
            {editing && <input type="hidden" name="id" value={editing.id} />}
            {sp.de === "recordes" && <input type="hidden" name="de" value="recordes" />}
            <label>
              Sexo
              <select name="sex" defaultValue={editing?.sex ?? (sp.sex === "F" ? "F" : "M")}>
                {SEXES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
            <label>
              Distância
              <select name="event" defaultValue={editing?.event ?? (EVENTS.some((e) => e.key === sp.event) ? sp.event : "maratona")}>
                {EVENTS.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
              </select>
            </label>
            <label>
              Tipo de prova
              <select name="env" defaultValue={editing?.env ?? (ENVS.some((e) => e.key === sp.env) ? sp.env : "estrada")}>
                {ENVS.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
              </select>
            </label>
            <label>
              Marca
              <input name="mark" required placeholder="2:06:36 · 13:02.86 · 20942 (hora)" defaultValue={editing ? formatMark(editing).replace(/\s|m$/g, "") : ""} />
            </label>
            <label>
              Atleta
              <input name="athlete" required defaultValue={editing?.athlete ?? ""} />
            </label>
            <label>
              Data
              <input type="date" name="record_date" defaultValue={editing?.record_date ? new Date(editing.record_date).toISOString().slice(0, 10) : ""} />
            </label>
            <label>
              Local
              <input name="place" placeholder="Cidade, país" defaultValue={editing?.place ?? ""} />
            </label>
            <label>
              Prova
              <input name="competition" defaultValue={editing?.competition ?? ""} />
            </label>
            <label className="wide">
              Fonte (link)
              <input name="source_url" type="url" placeholder="https://…" defaultValue={editing?.source_url ?? ""} />
            </label>
            <label className="wide check">
              <input type="checkbox" name="historico" defaultChecked={!editing} />
              Recorde batido: guardar a marca anterior no histórico (desmarca se for só uma correção)
            </label>
            <div className="wide actions">
              <button className="btn" type="submit">Guardar</button>
              <Link href={sp.de === "recordes" ? `/recordes?s=${editing?.sex ?? sp.sex ?? "M"}` : "/admin/recordes"}>Cancelar</Link>
            </div>
          </form>
          {editing && (
            <form action={deleteRecord} className="delete-form">
              <input type="hidden" name="id" value={editing.id} />
              <label className="check"><input type="checkbox" name="confirmar" /> Quero apagar este recorde</label>
              <button className="btn secondary" type="submit">Apagar</button>
            </form>
          )}
        </div>
      )}

      {SEXES.map((s) => (
        <div key={s.key}>
          <h2>{s.label}</h2>
          <div className="card tablewrap">
            <table>
              <thead>
                <tr><th>Distância</th><th>Tipo</th><th className="num">Marca</th><th>Atleta</th><th className="hide-sm">Data</th><th className="hide-sm">Atualizado</th><th></th></tr>
              </thead>
              <tbody>
                {sortRecords(records.filter((r) => r.sex === s.key)).map((r) => (
                  <tr key={r.id} className={r.id === editId ? "editing" : ""}>
                    <td>{eventLabel(r.event)}</td>
                    <td>{envLabel(r.env)}</td>
                    <td className="num rec-mark-sm">{formatMark(r)}</td>
                    <td>{r.athlete}</td>
                    <td className="hide-sm nowrap">{r.record_date ? formatDate(r.record_date) : "—"}</td>
                    <td className="hide-sm small muted nowrap">{formatDate(r.updated_at)}</td>
                    <td className="num"><Link href={`/admin/recordes?editar=${r.id}#form`}>Editar</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {history.length > 0 && (
        <>
          <h2>Histórico (recordes anteriores)</h2>
          <div className="card tablewrap">
            <table>
              <thead>
                <tr><th>Distância</th><th>Sexo</th><th className="num">Marca</th><th>Atleta</th><th className="hide-sm">Data</th><th className="hide-sm">Substituído</th></tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{eventLabel(h.event)} · {envLabel(h.env)}</td>
                    <td>{h.sex}</td>
                    <td className="num">{formatMark(h)}</td>
                    <td>{h.athlete}</td>
                    <td className="hide-sm nowrap">{h.record_date ? formatDate(h.record_date) : "—"}</td>
                    <td className="hide-sm small muted nowrap">{formatDate(h.replaced_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
