import { after } from "next/server";
import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field } from "@/lib/server/api-helpers";
import { notifyMatchDue } from "@/lib/notify";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/matches/notify-due { matchId }: the app calls this right after finalize_match, so each
 * player gets his QR code on WhatsApp (paying by QR). Only the captain/treasurer of that team (the
 * database checks it); each player is messaged once per match.
 */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  const matchId = body ? field(body, "matchId") : "";
  if (!matchId) return apiError("Something went wrong. Please try again.");
  after(() => notifyMatchDue(supabase, matchId));
  return json({ ok: true });
});
