import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { friendly, type ActionResult } from "@/lib/actions/result";
import { parseRupees } from "@/lib/money/split";
import { notifyAmountChanged } from "@/lib/notify";

/**
 * Adjustments (extra costs and refunds on an archived match) that tell players on
 * WhatsApp. Shared by the website's server actions and the app's /api/v1/adjustments
 * routes, so the checks and words are identical. Every rule is checked again in the database.
 */
export interface AdjustmentInput {
  matchId: string; kind: string; amount: string; category: string; reason: string; paidBy: string;
  /** null = everyone who played (waived players don't share it). */
  players: string[] | null;
  /** The captain said yes to "more than the whole match cost". */
  confirmBig: boolean;
}

export async function addAdjustment(supabase: SupabaseClient, x: AdjustmentInput): Promise<ActionResult> {
  const amount = parseRupees(x.amount);
  if (x.kind !== "extra" && x.kind !== "refund") return { error: "Choose extra cost or refund." };
  if (!amount || amount <= 0) return { error: "Enter the amount in rupees." };
  if (amount % 100 !== 0) return { error: "Use whole rupees." };
  if (x.reason.trim().length < 3) return { error: "Write a reason players will see." };
  if (x.players && x.players.length === 0) return { error: "Tick at least one player." };
  const { data, error } = await supabase.rpc("add_adjustment", {
    p_match: x.matchId, p_kind: x.kind, p_amount_paise: amount, p_category: x.category || "other",
    p_reason: x.reason.trim(), p_paid_by: x.paidBy, p_players: x.players, p_confirm_big: x.confirmBig,
  });
  if (error) return { error: friendly(error) };
  if (data) after(() => notifyAmountChanged(supabase, String(data)));
  return { ok: true };
}

/** Before it counts: cancel. After: "This was a mistake" (adds the opposite). */
export async function closeAdjustment(supabase: SupabaseClient, x: { adjustmentId: string; how: "cancel" | "mistake"; note: string }): Promise<ActionResult> {
  const { error } = x.how === "mistake"
    ? await supabase.rpc("correct_adjustment", { p_adj: x.adjustmentId, p_note: x.note.trim() })
    : await supabase.rpc("cancel_adjustment", { p_adj: x.adjustmentId, p_note: x.note.trim() });
  if (error) return { error: friendly(error) };
  after(() => notifyAmountChanged(supabase, x.adjustmentId));
  return { ok: true };
}

/** Admin: settle a questioned extra cost (count it, or cancel it), with a note for the team. */
export async function settleAdjustment(supabase: SupabaseClient, x: { adjustmentId: string; count: boolean; note: string }): Promise<ActionResult> {
  const { error } = await supabase.rpc("admin_settle_adjustment", { p_adj: x.adjustmentId, p_count: x.count, p_note: x.note.trim() });
  if (error) return { error: friendly(error) };
  // Players were told when it was added; tell them again only if it's taken back.
  if (!x.count) after(() => notifyAmountChanged(supabase, x.adjustmentId));
  return { ok: true };
}
