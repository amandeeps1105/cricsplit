import { apiError, apiRoute, json, readJson } from "@/lib/server/api";
import { field } from "@/lib/server/api-helpers";
import { recordPayment } from "@/lib/server/payments";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/payments/record { teamId, playerId, direction, method, amount, date, note?, proof?, saveKey? }:
 * the captain/treasurer records a payment or a pay-back; the player is told on WhatsApp (11 Dec 2026).
 */
export const POST = apiRoute(async (request, { supabase }) => {
  const body = await readJson(request);
  if (!body) return apiError("Something went wrong. Please try again.");
  const result = await recordPayment(supabase, {
    team: field(body, "teamId"), player: field(body, "playerId"), direction: field(body, "direction"),
    method: field(body, "method"), amount: field(body, "amount"), date: field(body, "date"),
    note: field(body, "note"), proof: field(body, "proof"), saveKey: field(body, "saveKey"),
  });
  return result.error ? apiError(result.error) : json({ ok: true });
});
