import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field } from "@/lib/server/api-helpers";
import { rejectPayment } from "@/lib/server/payments";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/payments/reject { paymentId, reason, neverArrived }: "Not received" for a payment
 * In Review, or reversing an approved one. The player is told on WhatsApp (never for "my mistake").
 */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  if (!body) return apiError("Something went wrong. Please try again.");
  const result = await rejectPayment(supabase, {
    paymentId: field(body, "paymentId"), reason: field(body, "reason"), neverArrived: body.neverArrived === true,
  });
  return result.error ? apiError(result.error) : json({ ok: true });
});
