import Link from "next/link";
import { getRecentRaces, getStats } from "@/lib/queries";
import { formatDate, HOMOLOGATION } from "@/lib/format";

// Dinâmica: o build não depende da base de dados.
export const dynamic = "force-dynamic";

export default async function Home() {
  const [stats, races] = await Promise.all([getStats(), getRecentRaces(20)]);
  return (
    <>
      <section className="hero">
        <h1>Todos os teus resultados, num só sítio.</h1>
        <p>
          Procura o teu nome e vê o teu histórico de provas em Portugal e as tuas melhores marcas por distância,
          separadas entre provas homologadas e não homologadas.
        </p>
        <form action="/pesquisa" className="bigsearch">
          <input name="q" placeholder="Nome do atleta (mín. 3 letras)" minLength={3} required />
          <button type="submit">Procurar</button>
        </form>
        <div className="stats">
          <div><b>{stats.results.toLocaleString("pt-PT")}</b><span className="muted small">resultados</span></div>
          <div><b>{stats.athletes.toLocaleString("pt-PT")}</b><span className="muted small">atletas</span></div>
          <div><b>{stats.races.toLocaleString("pt-PT")}</b><span className="muted small">provas</span></div>
        </div>
      </section>

      <h2>Provas recentes</h2>
      {races.length === 0 ? (
        <p className="notice">Ainda não há provas importadas. Corre o importador (ver README).</p>
      ) : (
        <div className="card tablewrap">
          <table>
            <thead>
              <tr><th>Data</th><th>Prova</th><th className="hide-sm">Local</th><th>Homologação</th><th className="num">Classificados</th></tr>
            </thead>
            <tbody>
              {races.map((r) => (
                <tr key={r.race_id}>
                  <td>{formatDate(r.event_date)}</td>
                  <td><Link href={`/prova/${r.race_id}`}>{r.event_name}</Link> <span className="muted">· {r.race_name}</span></td>
                  <td className="hide-sm">{r.city ?? "—"}</td>
                  <td><span className={HOMOLOGATION[r.homologation].cls}>{HOMOLOGATION[r.homologation].label}</span></td>
                  <td className="num">{r.finishers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
