import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getRace, getRaceResults } from "@/lib/queries";
import { HOMOLOGATION, formatDate, formatMs } from "@/lib/format";

export const revalidate = 3600;

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ g?: string }> };

async function load(idStr: string) {
  const id = Number(idStr);
  if (!Number.isInteger(id) || id <= 0) return null;
  return getRace(id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const race = await load((await params).id);
  if (!race) return { title: "Prova não encontrada" };
  return { title: `${race.event_name} — ${race.name} — classificação` };
}

export default async function RacePage({ params, searchParams }: Props) {
  const race = await load((await params).id);
  if (!race) notFound();
  const { g } = await searchParams;
  const rows = await getRaceResults(race.id, g);
  const h = HOMOLOGATION[race.homologation];

  return (
    <>
      <p className="muted small">{formatDate(race.event_date)}{race.city ? ` · ${race.city}` : ""}</p>
      <h1>{race.event_name}</h1>
      <p className="muted">
        {race.name} · {(race.distance_m / 1000).toLocaleString("pt-PT")} km · {race.surface} · {race.finishers} classificados
      </p>
      <div className="badges">
        {race.homologation_url ? (
          <a className={h.cls} href={race.homologation_url} target="_blank" rel="noopener">{h.label} ↗</a>
        ) : (
          <span className={h.cls}>{h.label}</span>
        )}
        {race.platform && <span className="badge badge-grey">Cronometragem: {race.platform}</span>}
        {race.source_url && <a className="badge badge-blue" href={race.source_url} target="_blank" rel="noopener">Classificação oficial ↗</a>}
      </div>

      <div className="filters">
        <Link href={`/prova/${race.id}`} className={!g ? "on" : ""}>Geral</Link>
        <Link href={`/prova/${race.id}?g=M`} className={g === "M" ? "on" : ""}>Masculinos</Link>
        <Link href={`/prova/${race.id}?g=F`} className={g === "F" ? "on" : ""}>Femininos</Link>
      </div>

      <div className="card tablewrap">
        <table>
          <thead>
            <tr>
              <th className="num">Pos.</th><th className="num hide-sm">Dorsal</th><th>Atleta</th>
              <th className="hide-sm">Escalão</th><th className="hide-sm">Clube</th>
              <th className="num">Oficial</th><th className="num">Chip</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="num">{r.status === "finisher" ? (g ? r.position_gender : r.position) ?? "—" : r.status.toUpperCase()}</td>
                <td className="num hide-sm">{r.bib ?? "—"}</td>
                <td>{r.slug ? <Link href={`/atleta/${r.slug}`}>{r.name}</Link> : r.name}</td>
                <td className="hide-sm">{r.category ?? "—"}</td>
                <td className="hide-sm muted">{r.club ?? "—"}</td>
                <td className="num">{formatMs(r.time_official_ms)}</td>
                <td className="num">{formatMs(r.time_chip_ms)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
