"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import * as server from "@/lib/server/adjustments";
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
  const r = await server.addAdjustment(await createClient(), {
    matchId: match, kind: str(form, "kind"), amount: str(form, "amount"), category: str(form, "category"), reason: str(form, "reason"),
    paidBy: str(form, "paid_by"), players: str(form, "who") !== "some" ? null : form.getAll("players").map(String), confirmBig: str(form, "confirm") === "1",
  });
  if (r.ok) refresh(match);
  return r;
}

/** Before it counts: cancel. After: "This was a mistake" (adds the opposite). */
export async function closeAdjustment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const r = await server.closeAdjustment(await createClient(), {
    adjustmentId: str(form, "adjustment"), how: str(form, "how") === "mistake" ? "mistake" : "cancel", note: str(form, "note"),
  });
  if (r.ok) refresh(str(form, "match"));
  return r;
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
  const r = await server.settleAdjustment(await createClient(), {
    adjustmentId: str(form, "adjustment"), count: str(form, "decision") === "count", note: str(form, "note"),
  });
  if (r.ok) refresh(str(form, "match"));
  return r;
}
