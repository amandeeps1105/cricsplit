import { supabaseEnv } from "@/lib/supabase/env";
import { serverLog } from "@/lib/server/log";
import { WAIT_MS } from "@/lib/wait-limits";

export const dynamic = "force-dynamic";

/**
 * GET /api/health: is the website up, and does the database answer? For the uptime check (Sentry),
 * because the landing page is a saved copy that still opens when the database is down.
 *
 * Open to anyone, so it says only yes (200) or no (503), never why. It asks the same question as
 * the landing page (current_announcement, public) with the public key, and throws the answer away.
 * A yes is kept for 30 s on Vercel's edge, so repeat calls mostly don't use server time or the
 * database; a no is never kept.
 */
export async function GET() {
  const problem = await databaseProblem();
  if (!problem) {
    return Response.json({ ok: true }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=30" } });
  }
  serverLog(`health: ${problem}`, { area: "health" });
  return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
}

/** Null when the database answered; otherwise a short reason for the server logs only. */
async function databaseProblem(): Promise<string | null> {
  try {
    const { url, key } = supabaseEnv();
    const res = await fetch(`${url}/rest/v1/rpc/current_announcement`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_place: "landing" }),
      cache: "no-store",
      signal: AbortSignal.timeout(WAIT_MS.health),
    });
    return res.ok ? null : `database answered ${res.status}`;
  } catch (e) {
    return `database didn't answer (${e instanceof Error ? e.name : "unknown"})`;
  }
}
