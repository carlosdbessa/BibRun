import Link from "next/link";
import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { EVENTS, formatMark, isAdmin, lastUpdate, listRecords, SEXES, type NationalRecord, type Sex } from "@/lib/records";

export const metadata: Metadata = { title: "Recordes nacionais" };
export const dynamic = "force-dynamic";

export default async function RecordesPage({ searchParams }: { searchParams: Promise<{ s?: string; ok?: string }> }) {
  const sp = await searchParams;
  const sex: Sex = sp.s === "F" ? "F" : "M";
  const [records, updated, user] = await Promise.all([listRecords(sex), lastUpdate(), currentUser()]);
  const admin = isAdmin(user);
  const find = (event: string, env: string) => records.find((r) => r.event === event && r.env === env);

  const track = EVENTS.filter((e) => e.kind === "pista" && records.some((r) => r.event === e.key));
  const roadAll = EVENTS.filter((e) => e.kind === "estrada").map((e) => ({ e, r: find(e.key, "estrada") }));
  const road = roadAll.filter((x) => x.r);
  const roadMissing = roadAll.filter((x) => !x.r).map((x) => x.e);

  return (
    <section>
      <div className="records-head">
        <div>
          <h1>Recordes nacionais</h1>
          <p className="muted">Melhores marcas de sempre de atletas portugueses, na pista e na estrada.</p>
        </div>
        {admin && <Link className="btn secondary" href="/admin/recordes">Editar recordes</Link>}
      </div>

      {admin && sp.ok && <p className="notice ok">Recorde guardado.</p>}

      <nav className="filters" aria-label="Sexo">
        {SEXES.map((s) => (
          <Link key={s.key} href={`/recordes?s=${s.key}`} className={s.key === sex ? "on" : ""}>{s.label}</Link>
        ))}
      </nav>

      {records.length === 0 ? (
        <p className="notice">Ainda não há recordes registados.</p>
      ) : (
        <>
          <h2>Pista</h2>
          <div className="card tablewrap">
            <table className="records">
              <thead>
                <tr><th>Distância</th><th>Ar livre</th><th>Pista coberta</th></tr>
              </thead>
              <tbody>
                {track.map((e) => (
                  <tr key={e.key}>
                    <td className="dist">{e.label}</td>
                    <td><Cell r={find(e.key, "ar_livre")} admin={admin} add={{ sex, event: e.key, env: "ar_livre" }} /></td>
                    <td><Cell r={find(e.key, "coberta")} admin={admin} add={{ sex, event: e.key, env: "coberta" }} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2>Estrada</h2>
          <div className="card tablewrap">
            <table className="records">
              <thead>
                <tr><th>Distância</th><th>Marca</th><th>Atleta</th><th className="hide-sm">Prova</th><th className="hide-sm">Data</th>{admin && <th></th>}</tr>
              </thead>
              <tbody>
                {road.map(({ e, r }) => (
                  <tr key={e.key}>
                    <td className="dist">{e.label}</td>
                    <td className="rec-mark">{formatMark(r!)}</td>
                    <td>
                      {r!.athlete}
                      <div className="small muted show-sm">{[r!.place, r!.record_date && formatDate(r!.record_date)].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="hide-sm">
                      {r!.source_url ? <a href={r!.source_url} target="_blank" rel="noopener noreferrer">{r!.competition ?? r!.place}</a> : (r!.competition ?? "")}
                      {r!.competition && r!.place && <div className="small muted">{r!.place}</div>}
                      {!r!.competition && !r!.source_url && <span className="muted">{r!.place}</span>}
                    </td>
                    <td className="hide-sm nowrap">{r!.record_date ? formatDate(r!.record_date) : "—"}</td>
                    {admin && <td className="num"><EditLink href={`/admin/recordes?editar=${r!.id}&de=recordes#form`} /></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {admin && roadMissing.length > 0 && (
            <p className="small" style={{ marginTop: 8 }}>
              Sem recorde:{" "}
              {roadMissing.map((e, i) => (
                <span key={e.key}>
                  {i > 0 && " · "}
                  <Link href={`/admin/recordes?novo=1&sex=${sex}&event=${e.key}&env=estrada&de=recordes#form`}>+ {e.label}</Link>
                </span>
              ))}
            </p>
          )}
        </>
      )}

      <p className="small muted" style={{ marginTop: 16 }}>
        Fonte: listas oficiais da{" "}
        <a href="https://www.fpatletismo.pt" target="_blank" rel="noopener noreferrer">Federação Portuguesa de Atletismo</a>.
        {updated && <> Atualizado a {formatDate(updated)}.</>}
      </p>
    </section>
  );
}

function EditLink({ href, label = "Editar" }: { href: string; label?: string }) {
  return (
    <Link href={href} className="rec-edit" title={label}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
      {label}
    </Link>
  );
}

function Cell({ r, admin, add }: { r?: NationalRecord; admin: boolean; add: { sex: string; event: string; env: string } }) {
  if (!r)
    return admin ? (
      <Link className="rec-edit" href={`/admin/recordes?novo=1&sex=${add.sex}&event=${add.event}&env=${add.env}&de=recordes#form`}>+ Adicionar</Link>
    ) : (
      <span className="muted">—</span>
    );
  const meta = [r.place, r.record_date && formatDate(r.record_date)].filter(Boolean).join(" · ");
  return (
    <div>
      <div className="rec-mark">{formatMark(r)}</div>
      <div>{r.athlete}</div>
      <div className="small muted" title={r.competition ?? undefined}>
        {r.source_url ? <a href={r.source_url} target="_blank" rel="noopener noreferrer">{meta}</a> : meta}
      </div>
      {admin && <EditLink href={`/admin/recordes?editar=${r.id}&de=recordes#form`} />}
    </div>
  );
}
