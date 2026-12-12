import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { athleteOfUser, authConfigured, currentUser, safeNext } from "@/lib/auth";
import { isAdmin } from "@/lib/records";
import { sendLink, signOut } from "./actions";

export const metadata: Metadata = { title: "Entrar" };
export const dynamic = "force-dynamic";

const ERROS: Record<string, string> = {
  email: "Escreve um email válido.",
  envio: "Não conseguimos enviar o email. Tenta de novo daqui a pouco.",
  limite: "Foram pedidos demasiados emails. Espera alguns minutos e tenta de novo.",
  link: "O link expirou ou já foi usado. Pede um novo.",
  config: "O login ainda não está configurado neste servidor.",
};

export default async function EntrarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const user = await currentUser();

  if (user) {
    const athlete = await athleteOfUser(user.id);
    if (sp.next) redirect(next);
    return (
      <section className="narrow">
        <h1>A tua conta</h1>
        <p>Entraste como <strong>{user.email}</strong>.</p>
        {athlete ? (
          <p>O teu perfil: <Link href={`/atleta/${athlete.slug}`}>{athlete.display_name}</Link></p>
        ) : (
          <p>Ainda não tens perfil. <Link href="/procurar">Procura as tuas provas</Link> e guarda as que são tuas.</p>
        )}
        {isAdmin(user) && (
          <div className="card admin-box">
            <b>Administração</b>
            <p className="muted small">A tua conta tem acesso de administrador.</p>
            <Link className="btn" href="/admin/recordes">Editar recordes nacionais</Link>
          </div>
        )}
        <form action={signOut}>
          <button className="btn secondary" type="submit">Sair</button>
        </form>
      </section>
    );
  }

  return (
    <section className="narrow">
      <h1>Entrar</h1>
      {sp.enviado ? (
        <div className="notice ok">
          <p>Enviámos um link para <strong>{sp.enviado}</strong>. Abre-o neste dispositivo para entrar.</p>
          <p className="muted">Não chegou? Vê a pasta de spam ou pede outro daqui a um minuto.</p>
        </div>
      ) : (
        <p>Para guardares provas no teu perfil precisas de entrar. Recebes um link por email — sem passwords.</p>
      )}
      {sp.erro && <p className="notice error">{ERROS[sp.erro] ?? "Algo correu mal. Tenta de novo."}</p>}
      {authConfigured ? (
        <form action={sendLink} className="stack">
          <input type="hidden" name="next" value={next} />
          <label>
            Email
            <input type="email" name="email" required autoComplete="email" placeholder="o.teu@email.pt" />
          </label>
          <button className="btn" type="submit">Enviar link de entrada</button>
        </form>
      ) : (
        <p className="notice error">{ERROS.config}</p>
      )}
      <p className="muted small">
        Usamos o email só para entrares e para te contactarmos sobre o teu perfil. <Link href="/privacidade">Privacidade</Link>.
      </p>
    </section>
  );
}
