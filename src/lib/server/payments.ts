import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { friendly, type ActionResult } from "@/lib/actions/result";
import { notifyNotReceived, notifyPaymentApproved, notifyPaymentRecorded } from "@/lib/notify";
import { parseRupees } from "@shared/money/split";
import { recordedAt } from "@shared/payments";
import { isProofPath } from "@shared/proof";
import { withSaveKey } from "@shared/save-key";

/**
 * Approving a payment, or marking it not received / reversing it. Shared by the
 * website's server actions and the app's /api/v1/payments/* routes, so the checks
 * and words are identical. They run on the server because the player is told on
 * WhatsApp, after the response.
 */
export async function confirmPayment(supabase: SupabaseClient, paymentId: string, method?: string): Promise<ActionResult> {
  // Optional (15 Dec 2026): approve it as paid another way (e.g. he picked UPI but paid cash).
  const asMethod = method === "cash" || method === "upi" ? method : null;
  const { error } = await supabase.rpc("confirm_payment", { p_payment: paymentId, p_method: asMethod });
  if (error) return { error: friendly(error) };
  after(() => notifyPaymentApproved(supabase, paymentId));
  return { ok: true };
}

export async function rejectPayment(
  supabase: SupabaseClient, input: { paymentId: string; reason: string; neverArrived: boolean },
): Promise<ActionResult> {
  const { error } = await supabase.rpc("reject_payment", {
    p_payment: input.paymentId, p_reason: input.reason.trim(), p_never_arrived: input.neverArrived,
  });
  if (error) return { error: friendly(error) };
  // Not received, or the money never arrived; never "my mistake".
  after(() => notifyNotReceived(supabase, input.paymentId));
  return { ok: true };
}

/**
 * Record a payment (money in) or a pay-back (money out), already approved. Shared by the
 * website's server action and the app's /api/v1/payments/record. The player is told on
 * WhatsApp after the response (owner, 11 Dec 2026); a UPI pay-back carries the screenshot,
 * which the database requires.
 */
export async function recordPayment(supabase: SupabaseClient, input: {
  team: string; player: string; direction: string; method: string; amount: string; date: string; note: string; proof: string;
  /** The form's own number: the same one again gets the first save back (28 Dec 2026). */
  saveKey?: string;
}): Promise<ActionResult> {
  const direction = input.direction === "out" ? "out" : "in";
  const method = input.method === "upi" ? "upi" : "cash";
  const amount = parseRupees(input.amount);
  if (!input.player) return { error: "Choose the player." };
  if (!amount || amount <= 0) return { error: "Enter the amount." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Pick the date." };
  const { data, error } = await withSaveKey(supabase.rpc("record_payment", {
    p_team: input.team,
    p_player: input.player,
    p_amount_paise: amount,
    p_direction: direction,
    p_method: method,
    // Midday India time on the chosen date, so the date never shifts.
    p_paid_at: recordedAt(input.date),
    p_note: input.note,
    // Section T2: the screenshot, UPI only.
    p_proof: method === "upi" && isProofPath(input.proof) ? input.proof : null,
  }), input.saveKey);
  if (error) return { error: friendly(error) };
  if (typeof data === "string") {
    after(async () => {
      // A second try of the same form: the player was already told.
      const { data: first } = await supabase.rpc("tell_once", { p_result: data });
      if (first !== false) await notifyPaymentRecorded(supabase, data);
    });
  }
  return { ok: true };
}
