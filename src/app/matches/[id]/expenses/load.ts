import "server-only";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canManage, getMatch, getMatchDetail, getMe, getRoster, getTeam } from "@/lib/data";
import { byPlayerOrder } from "@shared/player-order";
import { payersFor } from "@shared/payers";
import type { EditorInitial, EditorPlayer } from "./ExpenseEditor";

export async function loadEditor(matchId: string, expenseId: string | null) {
  const supabase = await createClient();
  const [match, me] = await Promise.all([getMatch(supabase, matchId), getMe(supabase)]);
  if (!match) notFound();
  const team = await getTeam(supabase, match.team_id);
  if (!team) notFound();
  if (!canManage(team, me) || match.status !== "draft") redirect(`/matches/${matchId}`);

  const [roster, detail] = await Promise.all([getRoster(supabase, team.id), getMatchDetail(supabase, matchId)]);
  const on = new Map(roster.map((r) => [r.player_id, r]));
  const players: EditorPlayer[] = detail.participants
    .map((p) => ({ id: p.player_id, name: on.get(p.player_id)?.full_name ?? "Former player", avatar: on.get(p.player_id)?.avatar_url, waivedForMatch: p.waived }))
    .sort(byPlayerOrder); // the order leftover rupees go out in, same as the database

  let initial: EditorInitial = {
    expenseId: null,
    amount: "",
    category: detail.expenses.length === 0 ? "ground" : "food",
    description: "",
    paidBy: "",
    splitType: detail.expenses.length === 0 ? "all" : "selected",
    selected: players.map((p) => p.id),
    adjustments: {},
  };

  if (expenseId) {
    const e = detail.expenses.find((x) => x.id === expenseId);
    if (!e) notFound();
    const ss = detail.shares.filter((s) => s.expense_id === expenseId);
    initial = {
      expenseId,
      amount: String(e.amount_paise / 100),
      category: e.category,
      description: e.description ?? "",
      paidBy: e.paid_by,
      splitType: e.split_type,
      selected: ss.map((s) => s.player_id),
      adjustments: Object.fromEntries(
        ss.filter((s) => s.adjustment !== "none").map((s) => [
          s.player_id,
          { mode: s.adjustment, fixed: s.fixed_paise !== null ? String(s.fixed_paise / 100) : "", reason: s.adjustment_reason ?? "" },
        ]),
      ),
    };
  }
  const named = (id: string) => ({ id, name: on.get(id)?.full_name ?? "Former player" });
  const { payers, start } = payersFor({
    playing: players, me, saved: expenseId ? named(initial.paidBy) : null,
    managers: { captain: named(team.captain_id), treasurer: team.treasurer_id ? named(team.treasurer_id) : null },
  });
  initial.paidBy = start;

  return { match, team, players, payers, initial, roundingTo: team.captain_id };
}
