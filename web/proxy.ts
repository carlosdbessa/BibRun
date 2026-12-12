import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// 1) Proteção por password (Basic Auth) enquanto o ChipRun não é lançado.
//    Ativa quando a variável SITE_PASSWORD existe; o utilizador pode ser qualquer um.
//    Para abrir o site ao público: apagar SITE_PASSWORD no Vercel e fazer redeploy.
// 2) Nenhuma página é indexada por motores de pesquisa (X-Robots-Tag), por decisão de privacidade.
//    Mais tarde: só perfis reclamados, por escolha do atleta.

function unauthorized() {
  return new NextResponse("Acesso restrito", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="ChipRun", charset="UTF-8"', "X-Robots-Tag": "noindex, nofollow" },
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

export async function proxy(request: NextRequest) {
  const expected = process.env.SITE_PASSWORD;
  if (expected && !passwordMatches(request.headers.get("authorization"), expected)) {
    return unauthorized();
  }
  let res = NextResponse.next({ request });

  // 3) Sessão de login (Supabase Auth): renova os cookies da sessão quando estão a expirar.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key && request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          res = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    });
    await supabase.auth.getUser();
  }

  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = {
  // Tudo exceto ficheiros estáticos do Next.js
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
