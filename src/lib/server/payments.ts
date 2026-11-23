import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { friendly, type ActionResult } from "@/lib/actions/result";
import { notifyNotReceived, notifyPaymentApproved } from "@/lib/notify";

/**
 * Approving a payment, or marking it not received / reversing it. Shared by the
 * website's server actions and the app's /api/v1/payments/* routes, so the checks
 * and words are identical. They run on the server because the player is told on
 * WhatsApp, after the response.
 */
export async function confirmPayment(supabase: SupabaseClient, paymentId: string): Promise<ActionResult> {
  const { error } = await supabase.rpc("confirm_payment", { p_payment: paymentId });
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
