import Link from "next/link";
import type { Metadata } from "next";
import { searchAthletes } from "@/lib/queries";

export const metadata: Metadata = { title: "Pesquisa", robots: { index: false } };

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const hits = await searchAthletes(q);
  return (
    <>
      <h1>Pesquisa</h1>
      <form action="/pesquisa" className="bigsearch">
        <input name="q" defaultValue={q} placeholder="Nome do atleta" minLength={3} required />
        <button type="submit">Procurar</button>
      </form>
      {q.trim().length < 3 ? (
        <p className="muted">Escreve pelo menos 3 letras.</p>
      ) : hits.length === 0 ? (
        <p className="notice">Nenhum atleta encontrado para «{q}». Experimenta só o primeiro e o último nome.</p>
      ) : (
        <>
          <p className="muted small">
            {hits.length} resultado(s). Pessoas com o mesmo nome podem aparecer juntas até reclamarem o perfil.
          </p>
          <div className="card tablewrap">
            <table>
              <thead><tr><th>Atleta</th><th className="hide-sm">Clubes</th><th className="num">Provas</th></tr></thead>
              <tbody>
                {hits.map((h) => (
                  <tr key={h.slug}>
                    <td><Link href={`/atleta/${h.slug}`}>{h.display_name}</Link> <span className="muted small">{h.gender ?? ""}</span></td>
                    <td className="hide-sm muted">{h.clubs ?? "—"}</td>
                    <td className="num">{h.race_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
