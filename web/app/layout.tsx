import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { athleteOfUser, currentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: { default: "ChipRun — o teu dorsal em todas as provas", template: "%s · ChipRun" },
  description: "Todos os resultados das provas de corrida em Portugal, num só perfil por atleta.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const athlete = user ? await athleteOfUser(user.id) : null;
  return (
    <html lang="pt-PT">
      <body>
        <header className="topbar">
          <div className="wrap topbar-inner">
            <Link href="/" className="brand">
              Chip<span>Run</span>
            </Link>
            <Link href="/procurar" className="toplink">Encontrar as minhas provas</Link>
            {user ? (
              <Link href={athlete ? `/atleta/${athlete.slug}` : "/entrar"} className="toplink account">
                {athlete ? athlete.display_name : "A minha conta"}
              </Link>
            ) : (
              <Link href="/entrar" className="toplink account">Entrar</Link>
            )}
            <form action="/pesquisa" className="topsearch">
              <input name="q" placeholder="Procurar atleta…" aria-label="Procurar atleta" minLength={3} />
            </form>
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
