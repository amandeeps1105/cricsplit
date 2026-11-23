"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyNotReceived, notifyPaymentApproved } from "@/lib/notify";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseRupees } from "@/lib/money/split";
import { cleanUtr, isValidUtr, PAY_OPTIONS } from "@/lib/upi";
import { friendly, type ActionResult } from "./result";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function refresh(team: string) {
  revalidatePath(`/teams/${team}`, "layout");
  revalidatePath("/dashboard");
}

export async function claimPayment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const team = str(form, "team");
  const amount = parseRupees(str(form, "amount"));
  const how = str(form, "how");
  const utr = cleanUtr(str(form, "utr"));
  if (!amount || amount <= 0) return { error: "Enter the amount you paid." };
  if (!PAY_OPTIONS.some((o) => o.value === how)) return { error: "Pick how you paid." };
  const cash = how === "cash";
  if (!cash && !isValidUtr(utr)) {
    return { error: "Enter the 12-digit UPI reference (UTR). It's in the payment's details in your UPI app." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_payment", {
    p_team: team,
    p_amount_paise: amount,
    p_method: cash ? "cash" : "upi",
    p_app: cash ? null : how,
    p_utr: cash ? null : utr,
  });
  if (error) return { error: friendly(error) };
  refresh(team);
  redirect(`/teams/${team}/pay?sent=1`);
}

export async function confirmPayment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const payment = str(form, "payment");
  const { error } = await supabase.rpc("confirm_payment", { p_payment: payment });
  if (error) return { error: friendly(error) };
  // Tell the player on WhatsApp, after the screen has updated.
  after(() => notifyPaymentApproved(supabase, payment));
  return { ok: true };
}

export async function rejectPayment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const payment = str(form, "payment");
  const { error } = await supabase.rpc("reject_payment", {
    p_payment: payment,
    p_reason: str(form, "reason"),
    p_never_arrived: str(form, "why") === "never_arrived",
  });
  if (error) return { error: friendly(error) };
  // WhatsApp the player (Not received, or the money never arrived; never "my mistake"), after the screen has updated.
  after(() => notifyNotReceived(supabase, payment));
  return { ok: true };
}

export async function recordPayment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const team = str(form, "team");
  const player = str(form, "player");
  const direction = str(form, "direction") === "out" ? "out" : "in";
  const method = str(form, "method") === "upi" ? "upi" : "cash";
  const amount = parseRupees(str(form, "amount"));
  const date = str(form, "date");
  if (!player) return { error: "Choose the player." };
  if (!amount || amount <= 0) return { error: "Enter the amount." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Pick the date." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_payment", {
    p_team: team,
    p_player: player,
    p_amount_paise: amount,
    p_direction: direction,
    p_method: method,
    // Midday India time on the chosen date, so the date never shifts.
    p_paid_at: new Date(`${date}T12:00:00+05:30`) > new Date() ? new Date().toISOString() : `${date}T12:00:00+05:30`,
    p_note: str(form, "note"),
  });
  if (error) return { error: friendly(error) };
  return { ok: true };
}

/** Undo a "Not received" or a reversal (within 7 days): Paid again at the original time. */
export async function restorePayment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("restore_payment", { p_payment: str(form, "payment") });
  if (error) return { error: friendly(error) };
  return { ok: true };
}

/** The captain/treasurer confirms they received team money from someone holding it (e.g. the old treasurer). */
export async function recordHandover(_: ActionResult, form: FormData): Promise<ActionResult> {
  const team = str(form, "team");
  const amount = parseRupees(str(form, "amount"));
  if (!amount || amount <= 0) return { error: "Enter the amount you received." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_handover", {
    p_team: team,
    p_from: str(form, "from"),
    p_amount_paise: amount,
    p_method: str(form, "method") === "cash" ? "cash" : "upi",
    p_note: str(form, "note"),
  });
  if (error) return { error: friendly(error) };
  return { ok: true };
}

/** A given-up debt was paid after all: the write-off is cancelled and the payment recorded; any hold on the player lifts. */
export async function settleWriteOff(_: ActionResult, form: FormData): Promise<ActionResult> {
  const method = str(form, "method");
  if (method !== "upi" && method !== "cash") return { error: "Choose UPI or cash." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("settle_write_off", { p_payment: str(form, "payment"), p_method: method });
  if (error) return { error: friendly(error) };
  refresh(str(form, "team"));
  return { ok: true };
}
