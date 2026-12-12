import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getAthlete, getAthleteResults, getBestMarks, type AthleteResult } from "@/lib/queries";
import { DISTANCE_LABEL, DISTANCE_ORDER, HOMOLOGATION, TRUST, formatDate, formatMs, pace } from "@/lib/format";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/records";
import { removeResults } from "./actions";

export const revalidate = 3600;

const GROUP_ORDER = ["5K", "10K", "15K", "HALF", "MARATHON", "OUTRAS"];
const GROUP_LABEL: Record<string, string> = {
  "5K": "5 km", "10K": "10 km", "15K": "15 km", HALF: "Meia maratona", MARATHON: "Maratona", OUTRAS: "Outras / trail",
};
const PLURAL: Record<string, [string, string]> = {
  "": ["prova", "provas"], "5K": ["prova de 5 km", "provas de 5 km"], "10K": ["prova de 10 km", "provas de 10 km"],
  "15K": ["prova de 15 km", "provas de 15 km"], HALF: ["meia maratona", "meias maratonas"],
  MARATHON: ["maratona", "maratonas"], OUTRAS: ["outra prova", "outras provas"],
};
const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

function groupOf(r: AthleteResult): string {
  return r.surface !== "estrada" || r.distance_class === "OTHER" ? "OUTRAS" : r.distance_class;
}
function toDate(d: Date | string): Date {
  return typeof d === "string" ? new Date(d) : d;
}
function yearOf(d: Date | string): string {
  return String(toDate(d).getUTCFullYear());
}
function plural(dist: string | null, n: number): string {
  const [one, many] = PLURAL[dist ?? ""];
  return n === 1 ? one : many;
}
function href(slug: string, d: string | null, ano: string | null): string {
  const q = new URLSearchParams();
  if (d) q.set("d", d);
  if (ano) q.set("ano", ano);
  const s = q.toString();
  return `/atleta/${slug}${s ? `?${s}` : ""}#resultados`;
}
function groupByMonth(rows: AthleteResult[], withYear: boolean) {
  const out: { key: string; label: string; count: number; rows: AthleteResult[] }[] = [];
  for (const r of rows) {
    const d = toDate(r.event_date);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    let g = out.find((x) => x.key === key);
    if (!g) {
      const label = MONTHS[d.getUTCMonth()] + (withYear ? ` ${d.getUTCFullYear()}` : "");
      g = { key, label, count: 0, rows: [] };
      out.push(g);
    }
    g.rows.push(r);
    g.count++;
  }
  return out.sort((a, b) => b.key.localeCompare(a.key));
}


type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ d?: string; ano?: string; novo?: string; ocupadas?: string; editar?: string; erro?: string; retiradas?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const a = await getAthlete(slug);
  if (!a) return { title: "Atleta não encontrado" };
  return {
    title: `${a.display_name} — resultados de corrida`,
    description: `Histórico de provas e melhores marcas de ${a.display_name} em Portugal.`,
  };
}

export default async function AthletePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const athlete = await getAthlete(slug);
  if (!athlete) notFound();
  const [marks, results] = await Promise.all([getBestMarks(athlete.id), getAthleteResults(athlete.id)]);
  const byClass = new Map(marks.map((m) => [m.distance_class, m]));
  const clubs = [...new Set(results.map((r) => r.club).filter(Boolean))];

  // Filtros: distância (?d=HALF) e ano (?ano=2026); agrupado por mês
  const sp = await searchParams;
  const user = await currentUser();
  const canEdit = Boolean(user && (athlete.user_id === user.id || isAdmin(user)));
  const editing = canEdit && sp.editar === "1";
  const dist = sp.d && GROUP_ORDER.includes(sp.d) ? sp.d : null;
  const byGroup = new Map<string, number>();
  for (const r of results) byGroup.set(groupOf(r), (byGroup.get(groupOf(r)) ?? 0) + 1);
  const ofDist = dist ? results.filter((r) => groupOf(r) === dist) : results;
  const yearCount = new Map<string, number>();
  for (const r of ofDist) yearCount.set(yearOf(r.event_date), (yearCount.get(yearOf(r.event_date)) ?? 0) + 1);
  const years = [...yearCount.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  const ano = sp.ano && yearCount.has(sp.ano) ? sp.ano : null;
  const shown = ano ? ofDist.filter((r) => yearOf(r.event_date) === ano) : ofDist;
  const months = groupByMonth(shown, !ano);

  return (
    <>
      {(sp.novo || sp.ocupadas) && (
        <div className={`notice ${Number(sp.ocupadas) ? "error" : "ok"}`}>
          {Number(sp.novo) > 0 && <p>Guardámos {sp.novo} {Number(sp.novo) === 1 ? "prova" : "provas"} no teu perfil.</p>}
          {Number(sp.ocupadas) > 0 && (
            <p>
              {sp.ocupadas} {Number(sp.ocupadas) === 1 ? "prova já está" : "provas já estão"} no perfil de outra pessoa e não
              {Number(sp.ocupadas) === 1 ? " foi movida" : " foram movidas"}. Se são tuas, escreve-nos pela página de{" "}
              <Link href="/privacidade">privacidade</Link>.
            </p>
          )}
        </div>
      )}
      {sp.retiradas && (
        <p className="notice ok">
          {Number(sp.retiradas) === 1 ? "Retirámos 1 prova do perfil." : `Retirámos ${sp.retiradas} provas do perfil.`}
        </p>
      )}
      <h1>{athlete.display_name}</h1>
      <p className="muted">
        {results.length} prova(s){clubs.length ? ` · ${clubs.slice(0, 3).join(", ")}` : ""}
        {!athlete.claimed && " · perfil não reclamado"}
      </p>

      <h2>Melhores marcas</h2>
      <div className="marks">
        {DISTANCE_ORDER.filter((d) => byClass.has(d)).map((d) => {
          const m = byClass.get(d)!;
          return (
            <div className="mark" key={d}>
              <div className="dist">{DISTANCE_LABEL[d]}</div>
              <div className="time">{formatMs(m.official_best_ms ?? m.overall_best_ms)}</div>
              <div className="sub">
                {m.official_best_ms != null ? (
                  <span className="badge badge-green">Oficial (homologada)</span>
                ) : (
                  <span className="badge badge-grey">Sem prova homologada</span>
                )}
              </div>
              {m.official_best_ms != null && m.overall_best_ms < m.official_best_ms && (
                <div className="sub">Melhor em qualquer prova: {formatMs(m.overall_best_ms)}</div>
              )}
              <div className="sub">{m.race_count} prova(s)</div>
            </div>
          );
        })}
        {marks.length === 0 && <p className="muted">Sem marcas em distâncias padrão de estrada.</p>}
      </div>
      <p className="muted small">
        A marca oficial só conta provas de estrada homologadas (FPA ou label World Athletics) com resultado verificado
        ou confirmado. Usa o tempo chip quando existe.
      </p>

      <div className="results-head">
        <h2 id="resultados">Resultados</h2>
        {canEdit && !editing && results.length > 0 && (
          <Link className="btn secondary small-btn" href={`/atleta/${slug}?editar=1#resultados`} scroll={false}>
            Retirar provas
          </Link>
        )}
      </div>

      <div className="filters" role="tablist" aria-label="Distância">
        <Link href={href(slug, null, ano)} className={!dist ? "on" : ""} scroll={false}>
          Todas <span className="count">{results.length}</span>
        </Link>
        {GROUP_ORDER.filter((g) => byGroup.get(g)).map((g) => (
          <Link key={g} href={href(slug, g, ano)} className={dist === g ? "on" : ""} scroll={false}>
            {GROUP_LABEL[g]} <span className="count">{byGroup.get(g)}</span>
          </Link>
        ))}
      </div>

      {years.length > 1 && (
        <div className="filters" aria-label="Ano">
          <Link href={href(slug, dist, null)} className={!ano ? "on" : ""} scroll={false}>
            Todos os anos
          </Link>
          {years.map(([y, n]) => (
            <Link key={y} href={href(slug, dist, y)} className={ano === y ? "on" : ""} scroll={false}>
              {y} <span className="count">{n}</span>
            </Link>
          ))}
        </div>
      )}

      <p className="summary">
        <b>{shown.length}</b> {plural(dist, shown.length)}
        {ano ? ` em ${ano}` : ""}
        {ano && months.length > 1 && (
          <span className="muted">
            {" · "}
            {months.map((m) => `${m.count} em ${m.label.toLowerCase()}`).join(", ")}
          </span>
        )}
        {!ano && years.length > 1 && (
          <span className="muted">
            {" · "}
            {years.map(([y, n]) => `${n} em ${y}`).join(", ")}
          </span>
        )}
      </p>

      {months.length === 0 && <p className="muted">Sem provas para este filtro.</p>}

      <form action={removeResults} id="retirar">
      <input type="hidden" name="slug" value={slug} />
      {editing && (
        <div className="notice editbar">
          <p>Marca as provas que <b>não são tuas</b> e carrega em Retirar. Deixam de aparecer no perfil e nas melhores marcas.</p>
          {sp.erro === "nada" && <p className="error-text">Marca pelo menos uma prova.</p>}
          <div className="editbar-actions">
            <button className="btn" type="submit">Retirar selecionadas</button>
            <Link href={`/atleta/${slug}#resultados`} scroll={false}>Cancelar</Link>
          </div>
        </div>
      )}

      {months.map((m) => (
        <section key={m.key} className="month">
          <h3>
            {m.label} <span className="count">{m.count}</span>
          </h3>
          <div className="card tablewrap">
            <table>
              <thead>
                <tr>
                  {editing && <th aria-label="Retirar"></th>}
                  <th>Data</th><th>Prova</th><th className="num">Tempo</th><th className="num hide-sm">Ritmo</th>
                  <th className="num hide-sm">Pos.</th><th className="hide-sm">Escalão</th><th>Fonte</th>
                </tr>
              </thead>
              <tbody>
                {m.rows.map((r) => (
                  <tr key={r.result_id}>
                    {editing && (
                      <td>
                        <input type="checkbox" name="r" value={r.result_id} aria-label={`Retirar ${r.event_name}`} />
                      </td>
                    )}
                    <td>{formatDate(r.event_date)}</td>
                    <td>
                      <Link href={`/prova/${r.race_id}`}>{r.event_name}</Link>
                      <div className="muted small">{[r.race_name, `${(r.distance_m / 1000).toLocaleString("pt-PT")} km`, r.surface].filter((v, i, a) => a.indexOf(v) === i && !(i === 0 && v.replace(/\s/g, "").toLowerCase() === a[1].replace(/\s/g, "").toLowerCase())).join(" · ")}</div>
                      <div className="badges">
                        {r.homologation_url ? (
                          <a href={r.homologation_url} target="_blank" rel="noopener" className={HOMOLOGATION[r.homologation].cls}>
                            {HOMOLOGATION[r.homologation].label} ↗
                          </a>
                        ) : (
                          <span className={HOMOLOGATION[r.homologation].cls}>{HOMOLOGATION[r.homologation].label}</span>
                        )}
                        <span className={TRUST[r.trust].cls}>{TRUST[r.trust].label}</span>
                      </div>
                    </td>
                    <td className="num">
                      <b>{r.status === "finisher" ? formatMs(r.time_ms) : r.status.toUpperCase()}</b>
                      {r.time_chip_ms != null && r.time_official_ms != null && (
                        <div className="muted small">oficial {formatMs(r.time_official_ms)}</div>
                      )}
                    </td>
                    <td className="num hide-sm">{pace(r.time_ms, r.distance_m)}</td>
                    <td className="num hide-sm">{r.position ?? "—"}{r.position_gender ? <div className="muted small">{r.position_gender}º género</div> : null}</td>
                    <td className="hide-sm">{r.category ?? "—"}</td>
                    <td>
                      {r.source_url && <a href={r.source_url} target="_blank" rel="noopener">Classificação ↗</a>}
                      {r.certificate_url && <div><a href={r.certificate_url} target="_blank" rel="noopener">Certificado ↗</a></div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      </form>

      <p className="notice small" style={{ marginTop: 24 }}>
        Este és tu? Em breve vais poder reclamar o perfil, separar resultados de homónimos e adicionar provas em falta.
        Para remover os teus dados vê <Link href="/privacidade">Privacidade</Link>.
      </p>
    </>
  );
}
