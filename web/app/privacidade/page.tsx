import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacidade e remoção de dados" };

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "privacidade@exemplo.pt";

export default function Privacy() {
  return (
    <>
      <h1>Privacidade e remoção de dados</h1>
      <h2>Que dados mostramos</h2>
      <p>
        Apenas o que consta das classificações oficiais publicadas pelas entidades de cronometragem: nome, dorsal,
        género, escalão, clube, posição e tempos. <b>Não recolhemos nem guardamos datas de nascimento</b>, contactos ou
        outros dados pessoais.
      </p>
      <h2>Só o que confirmares</h2>
      <p>
        Quando procuras o teu nome, consultamos as classificações nesse momento e <b>não guardamos nada</b> dessa pesquisa.
        Só ficam guardadas as provas que marcares como tuas, no teu perfil.
      </p>
      <h2>A tua conta</h2>
      <p>
        Para guardares provas entras com o teu email: recebes um link, sem password. Guardamos o email só para te
        identificar e para te contactarmos sobre o teu perfil; não aparece no site nem é partilhado. Cada conta tem um
        único perfil de atleta, e os resultados do teu perfil não podem ser guardados por outra pessoa.
      </p>
      <h2>De onde vêm</h2>
      <p>
        Cada resultado tem um link para a classificação oficial de origem. As entidades de cronometragem foram
        informadas desta utilização.
      </p>
      <h2>Remover os teus dados</h2>
      <p>
        Envia um email para <a href={`mailto:${CONTACT}?subject=Remo%C3%A7%C3%A3o%20de%20dados`}>{CONTACT}</a> com o
        link do teu perfil. O perfil é ocultado e os teus resultados deixam de estar associados ao teu nome nas
        classificações desta plataforma.
      </p>
    </>
  );
}
