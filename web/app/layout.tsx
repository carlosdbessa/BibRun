import type { Metadata } from "next";
import Link from "next/link";
import { Barlow, Barlow_Condensed } from "next/font/google";
import "./globals.css";
import { athleteOfUser, currentUser } from "@/lib/auth";

const display = Barlow_Condensed({ weight: "700", subsets: ["latin", "latin-ext"], variable: "--nf-display" });
const body = Barlow({ weight: ["400", "500", "600"], subsets: ["latin", "latin-ext"], variable: "--nf-body" });

export const metadata: Metadata = {
  title: { default: "ChipRun — o teu dorsal em todas as provas", template: "%s · ChipRun" },
  description: "Todos os resultados das provas de corrida em Portugal, num só perfil por atleta.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const athlete = user ? await athleteOfUser(user.id) : null;
  return (
    <html lang="pt-PT" className={`${display.variable} ${body.variable}`}>
      <body>
        <header className="topbar">
          <div className="wrap topbar-inner">
            <Link href="/" className="brand">
              Chip<span>Run</span>
            </Link>
            <Link href="/recordes" className="toplink nav">Recordes nacionais</Link>
            <form action="/pesquisa" className="topsearch">
              <input name="q" placeholder="Procurar atleta…" aria-label="Procurar atleta" minLength={3} />
            </form>
            {user ? (
              <Link
                href={athlete ? `/atleta/${athlete.slug}` : "/entrar"}
                className="avatar"
                title={athlete ? athlete.display_name : "A minha conta"}
                aria-label={athlete ? `Perfil de ${athlete.display_name}` : "A minha conta"}
              >
                {athlete ? (
                  initials(athlete.display_name)
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
                  </svg>
                )}
              </Link>
            ) : (
              <Link href="/entrar" className="avatar" title="Entrar" aria-label="Entrar">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
                </svg>
              </Link>
            )}
          </div>
        </header>
        <main className="wrap">{children}</main>
        <footer className="footer wrap">
          <p>
            Resultados recolhidos das classificações oficiais publicadas pelas entidades de cronometragem; cada
            resultado tem link para a fonte. Não guardamos datas de nascimento.{" "}
            <Link href="/privacidade">Privacidade e remoção de dados</Link>.
          </p>
        </footer>
      </body>
    </html>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}
