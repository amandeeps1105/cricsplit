"use server";

import { revalidatePath } from "next/cache";
import * as server from "@/lib/server/payments";
import { createClient } from "@/lib/supabase/server";
import { parseRupees } from "@/lib/money/split";
import { cleanUtr, isValidUtr, PAY_OPTIONS } from "@/lib/upi";
import { discardProof, replaceProof } from "@/lib/server/payment-proof";
import type { Doubt } from "@shared/doubts";
import { isProofPath, PROOF_TEXT } from "@shared/proof";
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
  const proof = str(form, "proof");
  if (!amount || amount <= 0) return { error: "Enter the amount you paid." };
  if (!PAY_OPTIONS.some((o) => o.value === how)) return { error: "Pick how you paid." };
  const cash = how === "cash";
  // Optional (paying by QR, 28 Nov 2026); when given, it must be the 12 digits.
  if (!cash && utr !== "" && !isValidUtr(utr)) {
    return { error: "The UPI reference (UTR) is the 12-digit number in your payment's details. Leave it empty if you can't find it." };
  }
  // Section T: a screenshot or a UTR (or both) for UPI.
  if (!cash && utr === "" && !isProofPath(proof)) return { error: PROOF_TEXT.needOne };
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_payment", {
    p_team: team,
    p_amount_paise: amount,
    p_method: cash ? "cash" : "upi",
    p_app: cash ? null : how,
    p_utr: cash || utr === "" ? null : utr,
    p_proof: cash || !isProofPath(proof) ? null : proof,
  });
  if (error) return { error: friendly(error) };
  // The button says "Payment Sent" first; ActionForm then opens the page and refreshes the rest.
  return { ok: true, to: `/teams/${team}/pay?sent=1` };
}

/** "Remove" on the Pay page, before submitting. */
export async function discardPaymentProof(path: string): Promise<void> {
  await discardProof(await createClient(), path);
}

/** Change (or add) the screenshot of my payment while it's In Review. */
export async function replacePaymentProof(_: ActionResult, form: FormData): Promise<ActionResult> {
  const result = await replaceProof(await createClient(), str(form, "payment"), str(form, "proof"));
  if (result.error) return result;
  revalidatePath("/payments");
  return { ok: true };
}

/** "Take it back" (16 Dec 2026): the player withdraws his own payment while it's In Review. */
export async function takeBackPayment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const { error } = await (await createClient()).rpc("take_back_payment", { p_payment: str(form, "payment") });
  if (error) return { error: friendly(error) };
  refresh(str(form, "team"));
  revalidatePath("/payments");
  return { ok: true };
}

/** The player took it back just before the captain tapped (16 Dec 2026): say so and refresh, so the card goes. */
function takenBackFirst(result: ActionResult): ActionResult {
  return result.error && /took this payment back/i.test(result.error) ? { gone: result.error } : result;
}

export async function confirmPayment(_: ActionResult, form: FormData): Promise<ActionResult> {
  return takenBackFirst(await server.confirmPayment(await createClient(), str(form, "payment"), str(form, "method")));
}

export async function rejectPayment(_: ActionResult, form: FormData): Promise<ActionResult> {
  return takenBackFirst(await server.rejectPayment(await createClient(), {
    paymentId: str(form, "payment"), reason: str(form, "reason"), neverArrived: str(form, "why") === "never_arrived",
  }));
}

export async function recordPayment(_: ActionResult, form: FormData): Promise<ActionResult> {
  return server.recordPayment(await createClient(), {
    team: str(form, "team"), player: str(form, "player"), direction: str(form, "direction"), method: str(form, "method"),
    amount: str(form, "amount"), date: str(form, "date"), note: str(form, "note"), proof: str(form, "proof"), saveKey: str(form, "save_key"),
  });
}

/** Before he records a UPI payment: others it may be the same as (2 Jan 2027). Only a warning, so no answer means none. */
export async function recordDoubts(team: string, player: string, proof: string, note: string): Promise<Doubt[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_doubts", { p_team: team, p_player: player, p_proof: proof || null, p_note: note || null });
  return error ? [] : ((data ?? []) as Doubt[]);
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
