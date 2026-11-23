import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field, fieldList } from "@/lib/server/api-helpers";
import { addAdjustment } from "@/lib/server/adjustments";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/adjustments { matchId, kind, amount, category, reason, paidBy, players | null, confirmBig }:
 * the captain adds an extra cost or a refund to an archived match; players are told on WhatsApp.
 */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  if (!body) return apiError("Something went wrong. Please try again.");
  const result = await addAdjustment(supabase, {
    matchId: field(body, "matchId"), kind: field(body, "kind"), amount: field(body, "amount"), category: field(body, "category"),
    reason: field(body, "reason"), paidBy: field(body, "paidBy"), players: Array.isArray(body.players) ? fieldList(body, "players") : null,
    confirmBig: body.confirmBig === true,
  });
  return result.error ? apiError(result.error) : json({ ok: true });
});
