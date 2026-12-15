// TEMPORÁRIO: diagnóstico de uma prova do catálogo vista a partir do servidor (só leitura, só URLs do catálogo). Apagar depois.
import { NextResponse, type NextRequest } from "next/server";
import { catalogRaces } from "@/lib/catalog";
import { USER_AGENT } from "@/lib/platforms/common";
import { formState, parseGrid, searchTerm } from "@/lib/platforms/aspxgrid";
import { parseMika, splitName } from "@/lib/platforms/mikatiming";

export const dynamic = "force-dynamic";

async function raw(url: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init, cache: "no-store", signal: AbortSignal.timeout(15000),
    headers: { "User-Agent": USER_AGENT, ...(init.headers ?? {}) },
  });
  const text = await res.text();
  return {
    status: res.status, finalUrl: res.url, redirected: res.redirected, length: text.length,
    contentType: res.headers.get("content-type"), setCookie: Boolean(res.headers.get("set-cookie")),
    text,
  };
}
const brief = (t: string) => t.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 600);

export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("id"));
  const nome = req.nextUrl.searchParams.get("nome") ?? "";
  const [race] = await catalogRaces({ only: id });
  if (!race) return NextResponse.json({ error: "prova não encontrada" }, { status: 404 });
  const out: Record<string, unknown> = { race: { id: race.id, platform: race.platform, url: race.url, params: race.params } };
  try {
    if (race.platform === "aspxgrid") {
      const g = await raw(race.url);
      out.get = { ...g, text: brief(g.text), state: Object.fromEntries(Object.entries(formState(g.text)).map(([k, v]) => [k, v.length])) };
      const body = new URLSearchParams({ __EVENTTARGET: "btnSearch", __EVENTARGUMENT: "", ...formState(g.text),
        txtKeyNome: searchTerm(nome), txtKeyDorsal: "", txtKeyEscalao: "0", txtKeySexo: "seleccione" });
      const p = await raw(race.url, { method: "POST", body: body.toString(), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
      out.post = { ...p, text: brief(p.text), rows: parseGrid(p.text, race.url).length };
    } else if (race.platform === "mikatiming") {
      const { first, last } = splitName(nome);
      const base = race.url.endsWith("/") ? race.url : `${race.url}/`;
      const body = new URLSearchParams({ lang: "EN_CAP", startpage: "start_responsive", startpage_type: "search",
        event: String(race.params.event ?? ""), "search[name]": last, "search[firstname]": first, "search[start_no]": "",
        num_results: "100", search_sort: "name", search_sort_order: "ASC", submit: "" });
      const p = await raw(`${base}?pid=search`, { method: "POST", body: body.toString(), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
      const rows = parseMika(p.text);
      out.post = { ...p, text: brief(p.text), rows: rows.length, names: rows.slice(0, 5).map((r) => `${r.name} (${r.nation})`) };
    } else {
      out.note = "só para aspxgrid e mikatiming";
    }
  } catch (e) {
    out.error = String(e);
  }
  return NextResponse.json(out);
}
