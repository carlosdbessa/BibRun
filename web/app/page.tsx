import { homeStats } from "@/lib/catalog";

// Dinâmica: o build não depende da base de dados.
export const dynamic = "force-dynamic";

const STEPS = [
  { t: "Procura o teu nome", d: "Vemos as classificações oficiais na hora. Não precisas de conta." },
  { t: "Confirma as tuas provas", d: "Marcas as que são tuas. Só essas ficam no teu perfil." },
  { t: "Mostra as tuas marcas", d: "O melhor tempo em cada distância, com a indicação de prova homologada." },
];

export default async function Home() {
  const stats = await homeStats();
  const pt = (n: number) => n.toLocaleString("pt-PT");
  return (
    <>
      <section className="home">
        <h1>Todos os teus resultados, num só sítio.</h1>

        {/* A pesquisa é um dorsal: o nome escreve-se onde o atleta o veria impresso. */}
        <form action="/procurar" className="bib">
          <span className="pin tl" aria-hidden="true" />
          <span className="pin tr" aria-hidden="true" />
          <span className="pin bl" aria-hidden="true" />
          <span className="pin br" aria-hidden="true" />
          <div className="bib-band" aria-hidden="true">ChipRun<small>Provas de estrada em Portugal</small></div>
          <div className="bib-body">
            <label htmlFor="nome">Nome e apelido</label>
            <input id="nome" name="nome" placeholder="O teu nome" autoComplete="name" minLength={5} required />
          </div>
          <div className="bib-foot">
            <button type="submit">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <line x1="16.5" y1="16.5" x2="21" y2="21" />
              </svg>
              Procurar provas
            </button>
          </div>
        </form>

        <p className="coverage">
          Procuramos em {pt(stats.races)} provas
          {stats.first_year ? ` de ${stats.first_year} a ${new Date().getFullYear()}` : ""}, nas classificações publicadas
          por {pt(stats.platforms)} plataformas de cronometragem.
        </p>
      </section>

      <ol className="how">
        {STEPS.map((s, i) => (
          <li key={s.t}>
            <span className="n" aria-hidden="true">{i + 1}</span>
            <b>{s.t}</b>
            <p>{s.d}</p>
          </li>
        ))}
      </ol>
    </>
  );
}
