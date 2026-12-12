import Link from "next/link";
import type { Metadata } from "next";
import { athleteOfUser, currentUser } from "@/lib/auth";
import { catalogRaces, catalogRacesByIds, catalogStats, claimStates, MAX_SEARCH } from "@/lib/catalog";
import { signClaim } from "@/lib/claim";
import { searchGlobal, searchRaces, SUPPORTED_SITES } from "@/lib/platforms";
import { formatDate, formatMs, HOMOLOGATION } from "@/lib/format";
import { addLink, saveSelected } from "./actions";

export const metadata: Metadata = { title: "Encontrar as minhas provas", robots: { index: false } };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type SP = { nome?: string; ano?: string; d?: string; so?: string; erro?: string };

const DISTANCES: [string, string][] = [
  ["", "Todas"], ["5000", "5 km"], ["10000", "10 km"], ["15000", "15 km"], ["21097", "Meia maratona"], ["42195", "Maratona"],
];
const ERRORS: Record<string, string> = {
  nada: "Escolhe pelo menos uma prova antes de guardar.",
  link: "Não reconheci esse link. Cola o endereço da página da classificação da prova.",
  campos: "Preenche o nome da prova, a data e a distância.",
};

const DIST_GROUPS = [
  { key: "MARATONA", label: "Maratona" },
  { key: "MEIA", label: "Meia maratona" },
  { key: "15K", label: "15 km" },
  { key: "10K", label: "10 km" },
  { key: "5K", label: "5 km" },
  { key: "OUTRAS", label: "Outras distâncias" },
] as const;

function distGroup(m: number): string {
  if (Math.abs(m - 42195) <= 300) return "MARATONA";
  if (Math.abs(m - 21097) <= 200) return "MEIA";
  if (Math.abs(m - 15000) <= 150) return "15K";
  if (Math.abs(m - 10000) <= 100) return "10K";
  if (Math.abs(m - 5000) <= 100) return "5K";
  return "OUTRAS";
}

function paceOf(ms: number | null | undefined, m: number): string {
  if (!ms || !m) return "";
  const s = Math.round(ms / 1000 / (m / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}/km`;
}

export default async function Procurar({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const user = await currentUser();
  const mine = user ? await athleteOfUser(user.id) : null;
  const nome = (sp.nome ?? "").trim().replace(/\s+/g, " ");
  const validName = nome.split(" ").filter((w) => w.length > 1).length >= 2;
  const only = sp.so && /^\d+$/.test(sp.so) ? Number(sp.so) : null;
  const stats = await catalogStats();

  let results: Awaited<ReturnType<typeof searchRaces>> = [];
  let searched = 0;
  let truncated = false;
  const globalCount = (await catalogStats({ globalOnly: true })).races;
  if (validName) {
    const all = await catalogRaces({ year: sp.ano, distance: sp.d, only });
    truncated = all.length > MAX_SEARCH;
    const races = all.slice(0, MAX_SEARCH);
    searched = races.length;
    const [perRace, global] = await Promise.all([
      searchRaces(races, nome, 8),
      only ? Promise.resolve([]) : searchGlobal(nome, (platform, ids) => catalogRacesByIds(platform, ids, { year: sp.ano, distance: sp.d })),
    ]);
    results = [...perRace, ...global]
      .filter((r) => r.hits.length > 0 || ((only || !r.race.id) && r.error))
      .sort((a, b) => new Date(b.race.event_date ?? 0).getTime() - new Date(a.race.event_date ?? 0).getTime());
  }
  const failed = results.filter((r) => r.error && r.hits.length === 0);
  const flat = results.flatMap((r) => (r.race.event_date ? r.hits.map((h) => ({ race: r.race, h })) : []));
  const states = await claimStates(
    flat.map(({ race, h }) => ({ date: new Date(race.event_date!).toISOString().slice(0, 10), distance_m: race.distance_m, bib: h.bib, name: h.name })),
    user?.id ?? null,
  );
  const rowsAll = flat.map((x, i) => ({ ...x, state: states[i] }));
  const alreadyMine = rowsAll.filter((x) => x.state === "mine").length;
  const groups = DIST_GROUPS.map((d) => ({
    ...d,
    rows: rowsAll.filter((x) => distGroup(x.race.distance_m) === d.key),
  })).filter((g) => g.rows.length > 0);
  const firstYear = stats.first ? new Date(stats.first).getFullYear() : new Date().getFullYear();
  const years = Array.from({ length: new Date().getFullYear() - firstYear + 1 }, (_, i) => new Date().getFullYear() - i);
  const t = Date.now();

  return (
    <>
      <h1>Encontrar as minhas provas</h1>
      <p className="muted" style={{ maxWidth: 680 }}>
        Escreve o teu nome tal como aparece nas classificações. Procuramos agora nas {stats.races} provas do nosso catálogo,
        diretamente nas plataformas de cronometragem. <b>Só guardamos as provas que confirmares como tuas.</b>
      </p>

      <form action="/procurar" className="searchform">
        <input name="nome" defaultValue={nome} placeholder="Nome e apelido (ex.: Carlos Bessa)" required minLength={5} />
        <select name="d" defaultValue={sp.d ?? ""} aria-label="Distância">
          {DISTANCES.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <select name="ano" defaultValue={sp.ano ?? ""} aria-label="Ano">
          <option value="">Todos os anos</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <button type="submit">Procurar</button>
      </form>

      {sp.erro && ERRORS[sp.erro] && <p className="notice error">{ERRORS[sp.erro]}</p>}
      {nome && !validName && <p className="notice">Escreve pelo menos o primeiro e o último nome.</p>}

      {validName && (
        <>
          <h2>
            {results.length === 0
              ? `Não encontrámos "${nome}" nas ${searched + (sp.so ? 0 : globalCount)} provas pesquisadas`
              : `Encontrámos "${nome}" em ${results.length - failed.length} prova(s)`}
          </h2>
          {truncated && (
            <p className="notice">
              Pesquisámos as {searched} provas mais recentes. Escolhe a distância ou o ano para procurar também nas mais antigas.
            </p>
          )}
          {results.length > 0 && (
            <form action={saveSelected}>
              <input type="hidden" name="nome" value={nome} />
              {alreadyMine > 0 && (
                <p className="notice ok small">
                  {alreadyMine} {alreadyMine === 1 ? "destas provas já está" : "destas provas já estão"} no teu perfil — estão assinaladas com ✓.
                </p>
              )}
              <nav className="filters distchips" aria-label="Distâncias">
                {groups.map((g) => (
                  <a key={g.key} href={`#d-${g.key}`}>
                    {g.label} <span className="count">{g.rows.length}</span>
                  </a>
                ))}
              </nav>
              {groups.map((g) => (
                <section key={g.key} id={`d-${g.key}`} className="distgroup">
                  <h3>
                    {g.label} <span className="muted small">· {g.rows.length} {g.rows.length === 1 ? "resultado" : "resultados"}</span>
                  </h3>
                  <div className="card tablewrap">
                    <table>
                      <thead>
                        <tr>
                          <th>É minha</th><th>Prova</th><th className="num">Tempo</th><th className="num hide-sm">Pos.</th>
                          <th className="hide-sm">Dorsal · Escalão</th>
                        </tr>
                      </thead>
                      <tbody>
                        {g.rows.map(({ race, h, state }, i) => (
                          <tr key={`${race.id}-${i}`} className={state ? `claimed ${state}` : undefined}>
                            <td>
                              {state === "mine" ? (
                                <span className="badge badge-green" title="Esta prova já está no teu perfil">✓ No teu perfil</span>
                              ) : state === "other" ? (
                                <>
                                  <input type="checkbox" disabled aria-label={`${race.event_name}: no perfil de outra pessoa`} />
                                  <div className="muted small">No perfil de outra pessoa</div>
                                </>
                              ) : (
                                <input type="checkbox" name="h" value={signClaim({ c: race.id, q: nome, h, t })}
                                  aria-label={`${race.event_name}: é minha`} />
                              )}
                            </td>
                            <td>
                              <b>{race.event_name}</b>
                              <div className="muted small">
                                {race.event_date ? formatDate(race.event_date) : ""} · {race.race_name} · {h.name}
                              </div>
                              <div className="badges">
                                <span className={HOMOLOGATION[race.homologation].cls}>{HOMOLOGATION[race.homologation].label}</span>
                                <a className="badge badge-blue" href={race.url} target="_blank" rel="noopener">Classificação ↗</a>
                              </div>
                            </td>
                            <td className="num">
                              <b>{formatMs(h.timeChipMs ?? h.timeOfficialMs)}</b>
                              <div className="muted small">{paceOf(h.timeChipMs ?? h.timeOfficialMs, race.distance_m)}</div>
                              {h.timeChipMs && h.timeOfficialMs ? <div className="muted small">oficial {formatMs(h.timeOfficialMs)}</div> : null}
                            </td>
                            <td className="num hide-sm">{h.position ?? "—"}</td>
                            <td className="hide-sm">{[h.bib, h.category].filter(Boolean).join(" · ") || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}
              {failed.length > 0 && (
                <p className="notice small">
                  Não foi possível consultar agora: {failed.map((f) => f.race.event_name).join(", ")}. Tenta de novo mais tarde.
                </p>
              )}
              <p className="muted small">
                Há pessoas com o mesmo nome: confirma o dorsal, o escalão e o tempo antes de marcar. Os resultados ficam
                ligados à classificação oficial de cada prova.
              </p>
              <button type="submit">Guardar as provas marcadas no meu perfil</button>
              <p className="muted small">
                {!user
                  ? "Para guardar vais entrar com o teu email (recebes um link, sem password)."
                  : mine
                    ? `Vão para o teu perfil: ${mine.display_name}.`
                    : `Vais criar o teu perfil, ligado a ${user.email}.`}
              </p>
            </form>
          )}
        </>
      )}

      <h2 id="link">Não encontras uma prova?</h2>
      <p className="muted" style={{ maxWidth: 680 }}>
        Cola o link da página da classificação. Funciona com: {SUPPORTED_SITES.join(", ")}. A prova fica no catálogo e
        procuramos logo o teu nome nela.
      </p>
      <form action={addLink} className="linkform">
        <input type="hidden" name="nome" value={nome} />
        <label className="wide">Link da classificação<input name="link" type="url" required placeholder="https://..." /></label>
        <label className="wide">Nome da prova<input name="prova" required placeholder="ex.: Meia Maratona de Braga 2026" /></label>
        <label>Data<input name="data" type="date" required /></label>
        <label>Distância
          <select name="distancia" defaultValue="10000">
            {DISTANCES.slice(1).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            <option value="outra">Outra…</option>
          </select>
        </label>
        <label>Outra distância (m)<input name="distancia_m" type="number" min={100} placeholder="ex.: 12000" /></label>
        <label>Cidade<input name="cidade" placeholder="opcional" /></label>
        <div className="wide"><button type="submit" disabled={!validName} title={validName ? "" : "Primeiro procura pelo teu nome"}>Adicionar e procurar</button></div>
      </form>
      {!validName && <p className="muted small">Primeiro procura pelo teu nome; depois podes adicionar provas em falta.</p>}
      <p className="muted small" style={{ marginTop: 24 }}>
        <Link href="/privacidade">Como tratamos os dados</Link>
      </p>
    </>
  );
}
