import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field } from "@/lib/server/api-helpers";
import { checkEmailCode } from "@/lib/server/sessions";

export const dynamic = "force-dynamic";

/** POST /api/v1/account/email-code/check { code }: checks the emailed code. */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  if (!body) return apiError("Something went wrong. Please try again.");
  const result = await checkEmailCode(supabase, field(body, "code"));
  return result.error ? apiError(result.error) : json({ ok: true });
});
