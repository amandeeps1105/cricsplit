import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field } from "@/lib/server/api-helpers";
import { addPlayer } from "@/lib/server/teams";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/teams/players { teamId, name, phone }: the captain adds a player, the
 * same as on the website (same checks and messages; the WhatsApp invite goes to
 * players who aren't registered yet, once per team).
 */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  if (!body) return apiError("Something went wrong. Please try again.");
  const result = await addPlayer(supabase, { teamId: field(body, "teamId"), name: field(body, "name"), phone: field(body, "phone") });
  return result.error ? apiError(result.error) : json({ ok: true, playerId: result.playerId ?? null });
});
