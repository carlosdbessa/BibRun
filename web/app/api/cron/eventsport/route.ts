import { NextResponse, type NextRequest } from "next/server";
import { discoverEventsport } from "@/lib/discovery/eventsport";

// Chamado pelo Vercel Cron (vercel.json). O Vercel envia "Authorization: Bearer <CRON_SECRET>".
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET não definido" }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }
  const report = await discoverEventsport(Date.now() + 50_000);
  console.log("[cron eventsport]", JSON.stringify(report));
  return NextResponse.json(report);
}
