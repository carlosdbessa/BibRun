import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1>Página não encontrada</h1>
      <p className="muted">
        O atleta ou a prova que procuras não existe ou foi removido. <Link href="/">Voltar ao início</Link>.
      </p>
    </>
  );
}
