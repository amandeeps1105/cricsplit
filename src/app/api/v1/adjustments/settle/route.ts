import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field } from "@/lib/server/api-helpers";
import { settleAdjustment } from "@/lib/server/adjustments";

export const dynamic = "force-dynamic";

/** POST /api/v1/adjustments/settle { adjustmentId, count, note }: the admin settles a questioned extra cost. */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  if (!body) return apiError("Something went wrong. Please try again.");
  const result = await settleAdjustment(supabase, { adjustmentId: field(body, "adjustmentId"), count: body.count === true, note: field(body, "note") });
  return result.error ? apiError(result.error) : json({ ok: true });
});
