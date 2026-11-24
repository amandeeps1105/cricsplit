import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field } from "@/lib/server/api-helpers";
import { matchStatement } from "@/lib/server/statement";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/v1/admin/statement { matchId } → { name, base64 }: the admin's match PDF, for the app to save and share. */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  if (!body) return apiError("Something went wrong. Please try again.");
  const result = await matchStatement(supabase, field(body, "matchId"));
  if ("error" in result) return apiError(result.error);
  return json({ name: result.name, base64: Buffer.from(result.pdf).toString("base64") });
});
