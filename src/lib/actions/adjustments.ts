"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseRupees } from "@/lib/money/split";
import { notifyAmountChanged } from "@/lib/notify";
import { friendly, type ActionResult } from "./result";

/**
 * Archiving and adjustments (extra costs and refunds on an archived match).
 * Every rule is checked again in the database; players are told on WhatsApp.
 */
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function refresh(matchId: string) {
  revalidatePath(`/matches/${matchId}`);
  revalidatePath("/dashboard");
}

export async function archiveMatch(_: ActionResult, form: FormData): Promise<ActionResult> {
  const match = str(form, "match");
  const supabase = await createClient();
  const { error } = await supabase.rpc("archive_match", { p_match: match });
  if (error) return { error: friendly(error) };
  refresh(match);
  return { ok: true };
}

export async function addAdjustment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const match = str(form, "match");
  const kind = str(form, "kind");
  const amount = parseRupees(str(form, "amount"));
  if (kind !== "extra" && kind !== "refund") return { error: "Choose extra cost or refund." };
  if (!amount || amount <= 0) return { error: "Enter the amount in rupees." };
  if (amount % 100 !== 0) return { error: "Use whole rupees." };
  if (str(form, "reason").length < 3) return { error: "Write a reason players will see." };
  const everyone = str(form, "who") !== "some";
  const players = everyone ? null : form.getAll("players").map(String);
  if (players && players.length === 0) return { error: "Tick at least one player." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_adjustment", {
    p_match: match, p_kind: kind, p_amount_paise: amount, p_category: str(form, "category") || "other",
    p_reason: str(form, "reason"), p_paid_by: str(form, "paid_by"), p_players: players, p_confirm_big: str(form, "confirm") === "1",
  });
  if (error) return { error: friendly(error) };
  if (data) after(() => notifyAmountChanged(supabase, String(data)));
  refresh(match);
  return { ok: true };
}

/** Before it counts: cancel. After: "This was a mistake" (adds the opposite). */
export async function closeAdjustment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = str(form, "adjustment");
  const how = str(form, "how");
  const supabase = await createClient();
  const { error } = how === "mistake"
    ? await supabase.rpc("correct_adjustment", { p_adj: id, p_note: str(form, "note") })
    : await supabase.rpc("cancel_adjustment", { p_adj: id, p_note: str(form, "note") });
  if (error) return { error: friendly(error) };
  after(() => notifyAmountChanged(supabase, id));
  refresh(str(form, "match"));
  return { ok: true };
}

export async function questionAdjustment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("question_adjustment", { p_adj: str(form, "adjustment"), p_reason: str(form, "note") });
  if (error) return { error: friendly(error) };
  refresh(str(form, "match"));
  return { ok: true };
}

export async function answerQuestion(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("answer_question", { p_question: str(form, "question"), p_answer: str(form, "note") });
  if (error) return { error: friendly(error) };
  refresh(str(form, "match"));
  return { ok: true };
}

export async function withdrawQuestion(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_question", { p_question: str(form, "question") });
  if (error) return { error: friendly(error) };
  refresh(str(form, "match"));
  return { ok: true };
}

/** Admin: settle a questioned extra cost (count it, or cancel it), with a note for the team. */
export async function settleAdjustment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = str(form, "adjustment");
  const count = str(form, "decision") === "count";
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_settle_adjustment", { p_adj: id, p_count: count, p_note: str(form, "note") });
  if (error) return { error: friendly(error) };
  // Players were told when it was added; tell them again only if it's taken back.
  if (!count) after(() => notifyAmountChanged(supabase, id));
  refresh(str(form, "match"));
  return { ok: true };
}
