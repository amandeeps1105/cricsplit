import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field } from "@/lib/server/api-helpers";
import { confirmPayment } from "@/lib/server/payments";

export const dynamic = "force-dynamic";

/** POST /api/v1/payments/confirm { paymentId }: the captain/treasurer approves a payment; the player is told on WhatsApp. */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  if (!body) return apiError("Something went wrong. Please try again.");
  const result = await confirmPayment(supabase, field(body, "paymentId"));
  return result.error ? apiError(result.error) : json({ ok: true });
});
