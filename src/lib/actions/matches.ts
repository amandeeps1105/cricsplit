"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { notifyMatchDue } from "@/lib/notify";
import { createClient } from "@/lib/supabase/server";
import { parseRupees } from "@/lib/money/split";
import { withSaveKey } from "@shared/save-key";
import { undoReasonProblem, waiverReasonProblem } from "@shared/waiver-reasons";
import { friendly, type ActionResult } from "./result";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function refresh(matchId: string, teamId?: string) {
  revalidatePath(`/matches/${matchId}`, "layout");
  if (teamId) revalidatePath(`/teams/${teamId}`, "layout");
  revalidatePath("/dashboard");
}

export async function createMatch(_: ActionResult, form: FormData): Promise<ActionResult> {
  const team = str(form, "team");
  const date = str(form, "date");
  const players = form.getAll("players").map(String);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Pick the match date." };
  if (players.length === 0) return { error: "Tick at least one player who played." };
  // "Repeat last match": the costs still ticked, shared by Everyone.
  const costs: { category: string; description: string | null; amount_paise: number }[] = [];
  for (const i of form.getAll("cost").map(String)) {
    const amount = parseRupees(str(form, `cost-amount-${i}`));
    if (!amount || amount <= 0) return { error: "Enter an amount for each ticked cost, or untick it." };
    costs.push({ category: str(form, `cost-category-${i}`), description: str(form, `cost-description-${i}`) || null, amount_paise: amount });
  }
  if (costs.length && !players.includes(str(form, "paidBy"))) return { error: "Choose who paid, from the players who played." };
  const supabase = await createClient();
  const match = { p_team: team, p_match_date: date, p_opponent: str(form, "opponent"), p_venue: str(form, "venue"), p_players: players };
  // Made from "Who's playing" (W28): the same draft, and the question closes.
  const question = str(form, "question");
  const { data, error } = question
    ? await supabase.rpc("create_match_from_question", {
        p_question: question, p_match_date: date, p_opponent: match.p_opponent, p_venue: match.p_venue, p_players: players })
    : costs.length
    ? await supabase.rpc("create_match_with_costs", { ...match, p_paid_by: str(form, "paidBy"), p_costs: costs })
    : await supabase.rpc("create_match", match);
  if (error) return { error: friendly(error) };
  revalidatePath(`/teams/${team}`, "layout");
  redirect(`/matches/${data}`);
}

export async function updateMatchPlayers(_: ActionResult, form: FormData): Promise<ActionResult> {
  const match = str(form, "match");
  const players = form.getAll("players").map(String);
  if (players.length === 0) return { error: "At least one player has to have played." };
  const supabase = await createClient();
  const { error: e1 } = await supabase.rpc("update_match", {
    p_match: match,
    p_match_date: str(form, "date"),
    p_opponent: str(form, "opponent"),
    p_venue: str(form, "venue"),
  });
  if (e1) return { error: friendly(e1) };
  const { error } = await supabase.rpc("set_participants", { p_match: match, p_players: players });
  if (error) return { error: friendly(error) };
  refresh(match, str(form, "team"));
  redirect(`/matches/${match}`);
}

export async function setWaiver(_: ActionResult, form: FormData): Promise<ActionResult> {
  const match = str(form, "match");
  const waived = str(form, "waived") === "true";
  const reason = str(form, "reason").trim();
  const problem = waived ? waiverReasonProblem(reason) : undoReasonProblem(reason);
  if (problem) return { error: problem };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_participant_waiver", {
    p_match: match,
    p_player: str(form, "player"),
    p_waived: waived,
    p_reason: reason,
  });
  if (error) return { error: friendly(error) };
  return { ok: true };
}

export interface ExpensePayload {
  expenseId: string | null;
  matchId: string;
  teamId: string;
  amount: string;
  category: string;
  description: string;
  paidBy: string;
  splitType: "all" | "selected" | "single";
  sharers: { player_id: string; adjustment: "none" | "fixed" | "waived" | "charged"; fixed_paise?: number | null; reason?: string }[];
  /** The form's own number: the same one again never adds a second cost (28 Dec 2026). */
  saveKey?: string;
}

export async function saveExpense(payload: ExpensePayload): Promise<ActionResult> {
  const amount = parseRupees(payload.amount);
  if (!amount || amount <= 0) return { error: "Enter the amount, like 1200." };
  if (!payload.paidBy) return { error: "Choose who paid for this." };
  for (const sh of payload.sharers) {
    const problem = sh.adjustment === "waived" || sh.adjustment === "fixed" ? waiverReasonProblem(sh.reason) : null;
    if (problem) return { error: problem };
  }
  const supabase = await createClient();
  const { error } = await withSaveKey(supabase.rpc("save_expense", {
    p_expense: payload.expenseId,
    p_match: payload.matchId,
    p_amount_paise: amount,
    p_category: payload.category,
    p_description: payload.description,
    p_paid_by: payload.paidBy,
    p_split_type: payload.splitType,
    p_sharers: payload.sharers,
  }), payload.saveKey);
  if (error) return { error: friendly(error) };
  refresh(payload.matchId, payload.teamId);
  redirect(`/matches/${payload.matchId}`);
}

export async function deleteExpense(_: ActionResult, form: FormData): Promise<ActionResult> {
  const match = str(form, "match");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_expense", { p_expense: str(form, "expense") });
  if (error) return { error: friendly(error) };
  refresh(match);
  redirect(`/matches/${match}`);
}

export async function finalizeMatch(_: ActionResult, form: FormData): Promise<ActionResult> {
  const match = str(form, "match");
  const supabase = await createClient();
  const { error } = await supabase.rpc("finalize_match", { p_match: match });
  if (error) return { error: friendly(error) };
  // Each player's QR code on WhatsApp, sent after the page has answered (paying by QR).
  after(() => notifyMatchDue(supabase, match));
  // The button says "Dues Shared" first; ActionForm then opens the page and refreshes the rest.
  return { ok: true, to: `/matches/${match}?finalized=1` };
}

export async function deleteMatch(_: ActionResult, form: FormData): Promise<ActionResult> {
  const match = str(form, "match");
  const team = str(form, "team");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_match", { p_match: match });
  if (error) return { error: friendly(error) };
  revalidatePath(`/teams/${team}`, "layout");
  redirect(`/teams/${team}`);
}

export async function reopenMatch(_: ActionResult, form: FormData): Promise<ActionResult> {
  const match = str(form, "match");
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_match", { p_match: match });
  if (error) return { error: friendly(error) };
  // No redirect: the page refreshes in place (redirects to the same page can
  // leave the button stuck on "Working…").
  return { ok: true };
}
