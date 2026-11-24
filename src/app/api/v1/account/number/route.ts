import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field } from "@/lib/server/api-helpers";
import { requestNumberChange } from "@/lib/server/account";

export const dynamic = "force-dynamic";

/** POST /api/v1/account/number { phone }: step 1 of a number change; the confirm link goes to the player's trusted email. */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  if (!body) return apiError("Something went wrong. Please try again.");
  const result = await requestNumberChange(supabase, field(body, "phone"));
  return result.error ? apiError(result.error) : json({ ok: true });
});
