import Link from "next/link";
import { homeStats } from "@/lib/catalog";
import { SUPPORTED_SITES } from "@/lib/platforms";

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
        <p>
          Procura o teu nome e vê o teu histórico de provas em Portugal e as tuas melhores marcas por distância,
          separadas entre provas homologadas e não homologadas.
        </p>
        <form action="/procurar" className="bigsearch">
          <input name="nome" placeholder="O teu nome e apelido" minLength={5} required />
          <button type="submit">Encontrar as minhas provas</button>
        </form>
        <p className="muted small">Procuramos o teu nome nas classificações oficiais e só guardamos as provas que confirmares.</p>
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

      <h2>Onde procuramos</h2>
      <p className="muted">Classificações publicadas por:</p>
      <ul className="sitechips">
        {SUPPORTED_SITES.map((s) => <li key={s}>{s}</li>)}
      </ul>
      <p className="muted small">
        Falta a tua prova? Na pesquisa podes colar o link da classificação e ela passa a fazer parte do catálogo.
        {" "}<Link href="/privacidade">Como tratamos os dados</Link>.
      </p>
    </>
  );
}
