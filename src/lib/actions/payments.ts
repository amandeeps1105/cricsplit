"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseRupees } from "@/lib/money/split";
import { cleanUtr, isValidUtr } from "@/lib/upi";
import { friendly, type ActionResult } from "./result";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function refresh(team: string) {
  revalidatePath(`/teams/${team}`, "layout");
  revalidatePath("/dashboard");
}

export async function claimPayment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const team = str(form, "team");
  const amount = parseRupees(str(form, "amount"));
  const utr = cleanUtr(str(form, "utr"));
  if (!amount || amount <= 0) return { error: "Enter the amount you paid." };
  if (utr && !isValidUtr(utr)) return { error: "The UTR is usually 12 digits. Check it in your UPI app's payment details." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_payment", { p_team: team, p_amount_paise: amount, p_utr: utr || null });
  if (error) return { error: friendly(error) };
  refresh(team);
  redirect(`/teams/${team}/pay?sent=1`);
}

export async function confirmPayment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const team = str(form, "team");
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_payment", { p_payment: str(form, "payment") });
  if (error) return { error: friendly(error) };
  refresh(team);
  return { ok: true };
}

export async function rejectPayment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const team = str(form, "team");
  const supabase = await createClient();
  const { error } = await supabase.rpc("reject_payment", { p_payment: str(form, "payment"), p_reason: str(form, "reason") });
  if (error) return { error: friendly(error) };
  refresh(team);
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
  refresh(team);
  return { ok: true };
}
