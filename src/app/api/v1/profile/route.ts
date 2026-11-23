import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field, fieldList } from "@/lib/server/api-helpers";
import { saveProfile } from "@/lib/server/profile";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/profile { fullName, upiId, playerTypes }: the same as saving the
 * Profile screen on the website (same checks, same messages, same notices).
 */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  if (!body) return apiError("Something went wrong. Please try again.");
  const result = await saveProfile(supabase, {
    fullName: field(body, "fullName"),
    upiId: field(body, "upiId"),
    playerTypes: fieldList(body, "playerTypes"),
  });
  return result.error ? apiError(result.error) : json({ ok: true });
});
