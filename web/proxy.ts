import { NextResponse, type NextRequest } from "next/server";

// 1) Proteção por password (Basic Auth) enquanto o BibRun não é lançado.
//    Ativa quando a variável SITE_PASSWORD existe; o utilizador pode ser qualquer um.
//    Para abrir o site ao público: apagar SITE_PASSWORD no Vercel e fazer redeploy.
// 2) Nenhuma página é indexada por motores de pesquisa (X-Robots-Tag), por decisão de privacidade.
//    Mais tarde: só perfis reclamados, por escolha do atleta.

function unauthorized() {
  return new NextResponse("Acesso restrito", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="BibRun", charset="UTF-8"', "X-Robots-Tag": "noindex, nofollow" },
  });
}

function passwordMatches(header: string | null, expected: string): boolean {
  if (!header?.startsWith("Basic ")) return false;
  try {
    const decoded = atob(header.slice(6));
    const password = decoded.slice(decoded.indexOf(":") + 1);
    if (password.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < password.length; i++) diff |= password.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
  } catch {
    return false;
  }
}

export function proxy(request: NextRequest) {
  const expected = process.env.SITE_PASSWORD;
  if (expected && !passwordMatches(request.headers.get("authorization"), expected)) {
    return unauthorized();
  }
  const res = NextResponse.next();
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = {
  // Tudo exceto ficheiros estáticos do Next.js
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
