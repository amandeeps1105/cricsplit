import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field } from "@/lib/server/api-helpers";
import { requestTeam } from "@/lib/server/teams";

export const dynamic = "force-dynamic";

/** POST /api/v1/teams/request { name, city, players, heard }: ask to start a team, as on the website; the admin is told by email and WhatsApp. */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  if (!body) return apiError("Something went wrong. Please try again.");
  const result = await requestTeam(supabase, { name: field(body, "name"), city: field(body, "city"), players: field(body, "players"), heard: field(body, "heard") });
  return result.error ? apiError(result.error) : json({ ok: true });
});
