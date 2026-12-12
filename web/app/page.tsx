import { homeStats } from "@/lib/catalog";

// Dinâmica: o build não depende da base de dados.
export const dynamic = "force-dynamic";

const STEPS = [
  {
    t: "Procura o teu nome",
    d: "Pesquisamos nas classificações oficiais das empresas de cronometragem, ao vivo, sem precisares de criar conta.",
  },
  {
    t: "Confirma as tuas provas",
    d: "Marcas “É minha” nas provas que são tuas. Só essas ficam guardadas — homónimos não entram no teu perfil.",
  },
  {
    t: "Mostra as tuas marcas",
    d: "O teu perfil junta o melhor tempo em cada distância e indica se a prova é homologada — útil para pedir a box de partida.",
  },
];

export default async function Home() {
  const stats = await homeStats();
  const pt = (n: number) => n.toLocaleString("pt-PT");
  return (
    <>
      <section className="hero">
        <h1>Todos os teus resultados, num só sítio.</h1>
        <form action="/procurar" className="bigsearch">
          <input name="nome" placeholder="O teu nome e apelido" minLength={5} required />
          <button type="submit" className="iconbtn" aria-label="Procurar" title="Procurar">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <line x1="16.5" y1="16.5" x2="21" y2="21" />
            </svg>
          </button>
        </form>
        <div className="stats">
          <div><b>{pt(stats.races)}</b><span className="muted small">provas no catálogo</span></div>
          {stats.first_year && <div><b>{stats.first_year}</b><span className="muted small">resultados desde</span></div>}
          <div><b>{pt(stats.platforms)}</b><span className="muted small">plataformas de cronometragem</span></div>
        </div>
      </section>

      <h2>Como funciona</h2>
      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={s.t} className="step">
            <span className="stepnum">{i + 1}</span>
            <b>{s.t}</b>
            <p className="muted">{s.d}</p>
          </li>
        ))}
      </ol>

    </>
  );
}
