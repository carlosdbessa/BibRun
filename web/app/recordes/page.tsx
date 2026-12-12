import Link from "next/link";
import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { EVENTS, formatMark, isAdmin, lastUpdate, listRecords, SEXES, type NationalRecord, type Sex } from "@/lib/records";

export const metadata: Metadata = { title: "Recordes nacionais" };
export const dynamic = "force-dynamic";

export default async function RecordesPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const sp = await searchParams;
  const sex: Sex = sp.s === "F" ? "F" : "M";
  const [records, updated, user] = await Promise.all([listRecords(sex), lastUpdate(), currentUser()]);
  const find = (event: string, env: string) => records.find((r) => r.event === event && r.env === env);

  const track = EVENTS.filter((e) => e.kind === "pista" && records.some((r) => r.event === e.key));
  const road = EVENTS.filter((e) => e.kind === "estrada").map((e) => ({ e, r: find(e.key, "estrada") })).filter((x) => x.r);

  return (
    <section>
      <div className="records-head">
        <div>
          <h1>Recordes nacionais</h1>
          <p className="muted">Melhores marcas de sempre de atletas portugueses, na pista e na estrada.</p>
        </div>
        {isAdmin(user) && <Link className="btn secondary" href="/admin/recordes">Editar recordes</Link>}
      </div>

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
                    <td><Cell r={find(e.key, "ar_livre")} /></td>
                    <td><Cell r={find(e.key, "coberta")} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2>Estrada</h2>
          <div className="card tablewrap">
            <table className="records">
              <thead>
                <tr><th>Distância</th><th>Marca</th><th>Atleta</th><th className="hide-sm">Prova</th><th className="hide-sm">Data</th></tr>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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

function Cell({ r }: { r?: NationalRecord }) {
  if (!r) return <span className="muted">—</span>;
  const meta = [r.place, r.record_date && formatDate(r.record_date)].filter(Boolean).join(" · ");
  return (
    <div>
      <div className="rec-mark">{formatMark(r)}</div>
      <div>{r.athlete}</div>
      <div className="small muted" title={r.competition ?? undefined}>
        {r.source_url ? <a href={r.source_url} target="_blank" rel="noopener noreferrer">{meta}</a> : meta}
      </div>
    </div>
  );
}
