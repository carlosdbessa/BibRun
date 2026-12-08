import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getAthlete, getAthleteResults, getBestMarks } from "@/lib/queries";
import { DISTANCE_LABEL, DISTANCE_ORDER, HOMOLOGATION, TRUST, formatDate, formatMs, pace } from "@/lib/format";

export const revalidate = 3600;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const a = await getAthlete(slug);
  if (!a) return { title: "Atleta não encontrado" };
  return {
    title: `${a.display_name} — resultados de corrida`,
    description: `Histórico de provas e melhores marcas de ${a.display_name} em Portugal.`,
  };
}

export default async function AthletePage({ params }: Props) {
  const { slug } = await params;
  const athlete = await getAthlete(slug);
  if (!athlete) notFound();
  const [marks, results] = await Promise.all([getBestMarks(athlete.id), getAthleteResults(athlete.id)]);
  const byClass = new Map(marks.map((m) => [m.distance_class, m]));
  const clubs = [...new Set(results.map((r) => r.club).filter(Boolean))];

  return (
    <>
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

      <h2>Resultados</h2>
      <div className="card tablewrap">
        <table>
          <thead>
            <tr>
              <th>Data</th><th>Prova</th><th className="num">Tempo</th><th className="num hide-sm">Ritmo</th>
              <th className="num hide-sm">Pos.</th><th className="hide-sm">Escalão</th><th>Fonte</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.result_id}>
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

      <p className="notice small" style={{ marginTop: 24 }}>
        Este és tu? Em breve vais poder reclamar o perfil, separar resultados de homónimos e adicionar provas em falta.
        Para remover os teus dados vê <Link href="/privacidade">Privacidade</Link>.
      </p>
    </>
  );
}
