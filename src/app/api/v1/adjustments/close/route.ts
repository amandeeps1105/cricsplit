import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field } from "@/lib/server/api-helpers";
import { closeAdjustment } from "@/lib/server/adjustments";

export const dynamic = "force-dynamic";

/** POST /api/v1/adjustments/close { adjustmentId, how: "cancel" | "mistake", note }: players are told on WhatsApp. */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  if (!body) return apiError("Something went wrong. Please try again.");
  const result = await closeAdjustment(supabase, {
    adjustmentId: field(body, "adjustmentId"), how: field(body, "how") === "mistake" ? "mistake" : "cancel", note: field(body, "note"),
  });
  return result.error ? apiError(result.error) : json({ ok: true });
});
