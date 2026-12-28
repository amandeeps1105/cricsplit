import type { MyPart } from "@shared/ticket-share";
import type { OwedBack } from "@shared/dues-by-match";
import "server-only";
import type { PaidFor } from "@shared/payments";
import type { OpenMatch } from "@shared/upi";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Category } from "@/components/icons";
import type { Grade } from "@/lib/money/payScore";
import type { PlayerType } from "@/lib/profile";

import type { AvailabilityQuestion, AvailabilityRow } from "@shared/availability";
import { batches } from "@shared/batches";
import { toProgressMap, type MatchProgress } from "@shared/matches";
import { byName, canManage, collectorOf, creationAccess, roleOf, sameNameLabels, teamsSharingAName, toDuesRows, type DuesRow, type Role, type SameName } from "@shared/teams";
import { mustAnswer } from "@/lib/server/answered";

export { byName, canManage, collectorOf, roleOf, type DuesRow, type Role };
export type { MatchProgress };
export type SplitType = "all" | "selected" | "single";
export type ShareAdjustment = "none" | "fixed" | "waived" | "charged";

export interface Team {
  id: string;
  name: string;
  captain_id: string;
  treasurer_id: string | null;
  logo_url: string | null;
  /** Set when the captain closed the team (settled, history kept, no new matches). */
  closed_at: string | null;
  /** Automatic WhatsApp dues reminders (on unless the captain or treasurer switched them off). */
  auto_reminders?: boolean;
  /** "T-7KQ3P" (owner, 9 Dec 2026). */
  short_id?: string | null;
}

export interface RosterRow {
  player_id: string;
  full_name: string;
  avatar_url: string | null;
  verified: boolean;
  member_status: "active" | "removed";
  role: Role;
  /** Masked, e.g. "am••••@okhdfc". The real ID only comes from upiForPayment(). */
  upi_id: string | null;
  /** Full number for the team's captain/treasurer (used only inside WhatsApp links, shown masked); masked for the admin. */
  phone: string | null;
  player_types: PlayerType[];
  pay_grade: Grade | null;
  dues_count: number;
  /** Captain/treasurer only: false when WhatsApp said this number can't get messages (null for everyone else). */
  whatsapp_ok?: boolean | null;
}

/** What the captain may still add (security round, group 2). */
export interface AddAllowance {
  /** The usual limit, for teams without one of their own. */
  team_default: number;
  team_max: number; team_count: number; hour_left: number; day_left: number; paused_until: string | null;
}

export async function getAddAllowance(supabase: SupabaseClient, teamId: string): Promise<AddAllowance | null> {
  const { data } = await supabase.rpc("add_player_allowance", { p_team: teamId });
  return (data as AddAllowance | null) ?? null;
}

/** Open "Who's playing" questions in one team, or in all of mine (W28). Empty while the admin's switch is off. */
export async function getAvailability(supabase: SupabaseClient, teamId?: string): Promise<AvailabilityRow[]> {
  const { data } = await supabase.rpc("my_availability", { p_team: teamId ?? null });
  return (data ?? []) as AvailabilityRow[];
}

/** One question with everyone's answer. A failed request is an error page with "try again", not "nothing here". */
export async function getAvailabilityQuestion(supabase: SupabaseClient, id: string): Promise<AvailabilityQuestion> {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return { found: false };
  const { data, error } = await supabase.rpc("availability_question", { p_question: id });
  if (error) throw new Error("Could not load who's playing");
  return (data ?? { found: false }) as AvailabilityQuestion;
}

/** Someone asking to join through the team's link (captain only). The number is masked by the database. */
export interface JoinRequest {
  id: string;
  full_name: string;
  avatar_url: string | null;
  phone_masked: string | null;
  asked_at: string;
  played_before: boolean;
}

/** Captain only: the team's live join link (if any) and who's waiting. */
export async function getJoinLink(supabase: SupabaseClient, teamId: string) {
  const [{ data: link }, { data: requests }] = await Promise.all([
    supabase.rpc("team_join_link", { p_team: teamId }),
    supabase.rpc("team_join_requests_list", { p_team: teamId }),
  ]);
  return {
    link: ((link ?? []) as { token: string; expires_at: string }[])[0] ?? null,
    requests: (requests ?? []) as JoinRequest[],
  };
}

export interface Match {
  id: string;
  team_id: string;
  match_date: string;
  opponent: string | null;
  venue: string | null;
  status: "draft" | "finalized";
  finalized_at: string | null;
  first_finalized_at?: string | null;
  archived_at?: string | null;
  /** "M-4H9X2C" (owner, 9 Dec 2026). */
  short_id?: string | null;
}

export interface Participant {
  player_id: string;
  waived: boolean;
  waive_reason: string | null;
  unwaive_reason?: string | null;
  unwaived_at?: string | null;
}

export interface Expense {
  id: string;
  match_id: string;
  amount_paise: number;
  category: Category;
  description: string | null;
  paid_by: string;
  split_type: SplitType;
  created_at: string;
  /** Set on the cost line an adjustment puts on an archived match. */
  adjustment_id: string | null;
}

export interface Share {
  expense_id: string;
  player_id: string;
  amount_paise: number;
  adjustment: ShareAdjustment;
  fixed_paise: number | null;
  adjustment_reason: string | null;
}



export async function getMe(supabase: SupabaseClient): Promise<string | null> {
  const { data } = await supabase.rpc("me");
  if (!data) mustAnswer();
  return (data as string | null) ?? null;
}

export async function getTeam(supabase: SupabaseClient, teamId: string): Promise<Team | null> {
  const { data } = await supabase.from("teams").select("id, name, captain_id, treasurer_id, logo_url, closed_at, auto_reminders, short_id").eq("id", teamId).maybeSingle();
  if (!data) mustAnswer();
  return (data as Team | null) ?? null;
}

export async function getRoster(supabase: SupabaseClient, teamId: string): Promise<RosterRow[]> {
  const { data } = await supabase.rpc("team_roster", { p_team: teamId });
  // Current players first, then former; each A to Z by name (ignoring case).
  return ((data ?? []) as RosterRow[])
    .map((r) => ({ ...r, dues_count: Number(r.dues_count) }))
    .sort((a, b) => (a.member_status === b.member_status ? 0 : a.member_status === "active" ? -1 : 1) || byName(a.full_name, b.full_name));
}

/**
 * "Last seen" for the team's verified players (section Q). Empty unless the signed-in person is the
 * captain or treasurer and the admin's switch is on (the database decides).
 */
export async function getTeamLastSeen(supabase: SupabaseClient, teamId: string): Promise<Map<string, string>> {
  const { data } = await supabase.rpc("team_last_seen", { p_team: teamId });
  return new Map(((data ?? []) as { player_id: string; last_seen: string | null }[])
    .filter((r) => r.last_seen).map((r) => [r.player_id, r.last_seen as string]));
}

export async function getTeamMatches(supabase: SupabaseClient, teamId: string): Promise<Match[]> {
  const { data } = await supabase
    .from("matches")
    .select("id, team_id, match_date, opponent, venue, status, finalized_at, first_finalized_at, archived_at")
    .eq("team_id", teamId)
    .order("match_date", { ascending: false })
    .order("created_at", { ascending: false });
  return (data ?? []) as Match[];
}

export async function getMatch(supabase: SupabaseClient, matchId: string): Promise<Match | null> {
  const { data } = await supabase
    .from("matches")
    .select("id, team_id, match_date, opponent, venue, status, finalized_at, first_finalized_at, archived_at, short_id")
    .eq("id", matchId)
    .maybeSingle();
  if (!data) mustAnswer();
  return (data as Match | null) ?? null;
}

export async function getMatchDetail(supabase: SupabaseClient, matchId: string) {
  const [{ data: parts }, { data: exps }] = await Promise.all([
    supabase.from("match_participants").select("player_id, waived, waive_reason, unwaive_reason, unwaived_at").eq("match_id", matchId),
    supabase
      .from("expenses")
      .select("id, match_id, amount_paise, category, description, paid_by, split_type, created_at, adjustment_id")
      .eq("match_id", matchId)
      .order("created_at"),
  ]);
  const expenses = ((exps ?? []) as Expense[]).map((e) => ({ ...e, amount_paise: Number(e.amount_paise) }));
  const ids = expenses.map((e) => e.id);
  // Captains/treasurers see every share; players see every share of the matches they played (database rules).
  const { data: shareRows } = ids.length
    ? await supabase
        .from("expense_shares")
        .select("expense_id, player_id, amount_paise, adjustment, fixed_paise, adjustment_reason")
        .in("expense_id", ids)
    : { data: [] };
  const shares = ((shareRows ?? []) as Share[]).map((s) => ({
    ...s,
    amount_paise: Number(s.amount_paise),
    fixed_paise: s.fixed_paise === null ? null : Number(s.fixed_paise),
  }));
  return { participants: (parts ?? []) as Participant[], expenses, shares };
}

/** The team's matches I was ticked as playing in (players see only these: owner, 6 Dec 2026). */
export async function getMyMatchIds(supabase: SupabaseClient, me: string, teamId: string) {
  const { data } = await supabase
    .from("match_participants")
    .select("match_id, matches!inner(team_id)")
    .eq("player_id", me)
    .eq("matches.team_id", teamId);
  return new Set(((data ?? []) as { match_id: string }[]).map((r) => r.match_id));
}

/** My part in each of these matches: my share, and whether it was waived or reduced. */
export async function getMySharesByMatch(supabase: SupabaseClient, me: string, matchIds: string[]) {
  const mine = new Map<string, MyPart>();
  if (matchIds.length === 0) return mine;
  const asked = await Promise.all(batches(matchIds).map((ids) => Promise.all([
    supabase.from("expense_shares").select("amount_paise, adjustment, expenses!inner(match_id)").eq("player_id", me).in("expenses.match_id", ids),
    supabase.from("match_participants").select("match_id, waived").eq("player_id", me).in("match_id", ids),
  ])));
  const shares = asked.flatMap(([s]) => s.data ?? []), parts = asked.flatMap(([, p]) => p.data ?? []);
  const of = (id: string) => {
    const part = mine.get(id) ?? { paise: 0, played: false, waived: false, someWaived: false, reduced: false };
    mine.set(id, part);
    return part;
  };
  for (const p of parts as { match_id: string; waived: boolean }[]) Object.assign(of(p.match_id), { played: true, waived: p.waived });
  for (const row of shares as unknown as { amount_paise: number; adjustment: string; expenses: { match_id: string } }[]) {
    const part = of(row.expenses.match_id);
    part.paise += Number(row.amount_paise);
    if (row.adjustment === "fixed") part.reduced = true;
    if (row.adjustment === "waived") part.someWaived = true;
  }
  return mine;
}

/** Per match: how much of the players' dues is paid (payments clear each player's oldest match first). */
export async function getMatchProgress(supabase: SupabaseClient, teamId: string) {
  const { data } = await supabase.rpc("team_match_progress", { p_team: teamId });
  return toProgressMap(data);
}

export async function getMatchTotals(supabase: SupabaseClient, matchIds: string[]) {
  if (matchIds.length === 0) return new Map<string, number>();
  const asked = await Promise.all(batches(matchIds).map((ids) => supabase.from("expenses").select("match_id, amount_paise").in("match_id", ids)));
  const totals = new Map<string, number>();
  for (const e of asked.flatMap((r) => r.data ?? []) as { match_id: string; amount_paise: number }[]) {
    totals.set(e.match_id, (totals.get(e.match_id) ?? 0) + Number(e.amount_paise));
  }
  return totals;
}

export async function getTeamDues(supabase: SupabaseClient, teamId: string): Promise<DuesRow[]> {
  const { data, error } = await supabase.rpc("team_dues", { p_team: teamId });
  if (error) return [];
  return toDuesRows(data);
}




export interface Payment {
  id: string;
  player_id: string;
  amount_paise: number;
  direction: "in" | "out";
  method: "upi" | "cash" | "write_off";
  /** For write-offs: "forgive" (let off) or "give_up" (won't pay; counts as unpaid). */
  write_off_kind?: "forgive" | "give_up" | null;
  pay_app: string | null;
  utr: string | null;
  /** CricSplit reference put in the UPI note ("CS-7A2F9C"); UPI payments players submit. */
  pay_ref?: string | null;
  note: string | null;
  status: "claimed" | "confirmed" | "rejected";
  paid_at: string;
  rejected_reason: string | null;
  rejected_at: string | null;
  claimed_by_player: boolean;
  /** The captain/treasurer marked the player's own claim "Not received" (a late mark). */
  not_received: boolean;
  /** How a rejected payment was meant; "withdrawn" = the player took it back while In Review (16 Dec 2026). */
  reject_kind?: string | null;
  created_at: string;
  /** Section T: when the screenshot was first added, how often it was changed, when it was deleted. */
  proof_added_at?: string | null;
  proof_changes?: number;
  proof_deleted_at?: string | null;
}

/** A team's payments. Captains/treasurers get everyone's; players get their own (database rules). */
export async function getTeamPayments(supabase: SupabaseClient, teamId: string, limit = 50): Promise<Payment[]> {
  const { data } = await supabase
    .from("payments")
    .select("id, player_id, amount_paise, direction, method, write_off_kind, pay_app, utr, pay_ref, note, status, paid_at, rejected_reason, rejected_at, claimed_by_player, not_received, reject_kind, created_at, proof_added_at, proof_changes, proof_deleted_at")
    .eq("team_id", teamId)
    .order("paid_at", { ascending: false })
    .limit(limit);
  return ((data ?? []) as Payment[]).map((p) => ({ ...p, amount_paise: Number(p.amount_paise) }));
}

/** When Reverse freezes for each approved payment in a team (captain, treasurer or admin). */
export async function getReverseUntil(supabase: SupabaseClient, teamId: string): Promise<Map<string, string>> {
  const { data } = await supabase.rpc("team_reverse_until", { p_team: teamId });
  return new Map(((data ?? []) as { payment_id: string; reverse_until: string | null }[])
    .filter((r) => r.reverse_until).map((r) => [r.payment_id, r.reverse_until as string]));
}

/** My CricSplit reference for the next payment I submit in this team ("CS-7A2F9C"), or null. */
export async function getMyPayRef(supabase: SupabaseClient, teamId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("my_pay_ref", { p_team: teamId });
  return !error && typeof data === "string" && /^CS-[0-9A-F]{6}$/.test(data) ? data : null;
}

/** The matches I still owe for in a team, oldest first, with what's left on each (for the UPI note). */
export async function getMyOpenMatches(supabase: SupabaseClient, teamId: string): Promise<OpenMatch[]> {
  const { data, error } = await supabase.rpc("my_open_matches", { p_team: teamId });
  if (error || !Array.isArray(data)) return [];
  return (data as OpenMatch[]).map((m) => ({ ...m, left_paise: Number(m.left_paise) }));
}

/** Which match(es) each of my payments paid for ("Your payments"), by payment id. */
export async function getMyPaymentMatches(supabase: SupabaseClient, teamId?: string) {
  const { data } = await supabase.rpc("my_payment_matches", teamId ? { p_team: teamId } : {});
  return new Map(((data ?? []) as { payment_id: string; matches: PaidFor[] }[]).map((r) => [r.payment_id, r.matches]));
}

export async function getMyBalance(supabase: SupabaseClient, teamId: string) {
  const { data } = await supabase.rpc("player_dues");
  const row = ((data ?? []) as { team_id: string; balance_paise: number; pending_claims_paise: number; held_paise: number; net_paise: number }[]).find((d) => d.team_id === teamId);
  return {
    balance: Number(row?.balance_paise ?? 0),
    pending: Number(row?.pending_claims_paise ?? 0),
    held: Number(row?.held_paise ?? 0),
    net: Number(row?.net_paise ?? 0),
  };
}

/** Teams I'm in, with my role, for navigation (e.g. the "new match" button). */
export async function getMyTeams(supabase: SupabaseClient) {
  const [me, { data }] = await Promise.all([
    getMe(supabase),
    supabase.from("teams").select("id, name, captain_id, treasurer_id, logo_url, closed_at, short_id").order("name"),
  ]);
  const teams = ((data ?? []) as Team[]).map((t) => ({ ...t, role: roleOf(t, me) }));
  return { me, teams, managed: teams.filter((t) => t.role !== "player" && !t.closed_at) };
}

/**
 * The captain line for teams of mine that share a name (W31), by team id. Usually there are none, and nothing is
 * asked; otherwise the captain's name comes from the team's roster, which its players can already see.
 */
export async function getSameNameLabels(supabase: SupabaseClient, teams: Team[], me: string | null): Promise<Map<string, SameName>> {
  const ask = teamsSharingAName(teams).filter((t) => t.captain_id !== me);
  const found = await Promise.all(ask.map(async (t) => {
    const { data } = await supabase.rpc("team_roster", { p_team: t.id });
    const captain = ((data ?? []) as { player_id: string; full_name: string }[]).find((r) => r.player_id === t.captain_id);
    return captain ? [[t.id, captain.full_name] as const] : [];
  }));
  return sameNameLabels(teams, new Map(found.flat()), me);
}

/** How many of each player's "I've paid" claims came back "Not received" in this team (captain/treasurer only). */
export async function getNotReceivedCounts(supabase: SupabaseClient, teamId: string) {
  const counts = new Map<string, number>();
  const { data } = await supabase.from("payments").select("player_id").eq("team_id", teamId).eq("not_received", true);
  for (const r of (data ?? []) as { player_id: string }[]) counts.set(r.player_id, (counts.get(r.player_id) ?? 0) + 1);
  return counts;
}

/** How many payments each player took back in this team in the last 30 days (captain/treasurer/admin; database-checked). */
export async function getTakenBackCounts(supabase: SupabaseClient, teamId: string) {
  const { data } = await supabase.rpc("team_taken_back_counts", { p_team: teamId });
  return new Map(((data ?? []) as { player_id: string; taken_back: number }[]).map((r) => [r.player_id, r.taken_back]));
}

/** When this player's UPI ID was changed, if in the last 48 hours (only for people who may pay them). */
export async function upiRecentlyChanged(supabase: SupabaseClient, teamId: string, playerId: string): Promise<string | null> {
  const { data } = await supabase.rpc("upi_recently_changed", { p_team: teamId, p_player: playerId });
  return typeof data === "string" ? data : null;
}

/** A real UPI ID, only when the database agrees it's needed to pay (collector, or paying a player back). */
export async function upiForPayment(supabase: SupabaseClient, teamId: string, playerId: string): Promise<string | null> {
  const { data } = await supabase.rpc("upi_for_payment", { p_team: teamId, p_player: playerId });
  return (data as string | null) ?? null;
}

export interface OwedPlayer {
  player_id: string;
  full_name: string;
  avatar_url: string | null;
  owed_paise: number;
  /** Which match(es) it's for: "For vs Lions, 4 Dec" (11 Dec 2026; captain/treasurer only). */
  for_text?: string | null;
}

/** Players the team owes (for the captain/treasurer, or someone holding team money). */
export async function getPlayersOwed(supabase: SupabaseClient, teamId: string): Promise<OwedPlayer[]> {
  const { data } = await supabase.rpc("players_owed", { p_team: teamId });
  return ((data ?? []) as OwedPlayer[]).map((r) => ({ ...r, owed_paise: Number(r.owed_paise) }));
}

export interface TeamLifecycle {
  finalized: number;
  drafts: number;
  payments: number;
  transfers: number;
  unsettled: number;
  in_review: number;
  holding: number;
  closed_at: string | null;
}

/** What's needed before the captain can delete or close a team. */
export async function getTeamLifecycle(supabase: SupabaseClient, teamId: string): Promise<TeamLifecycle | null> {
  const { data } = await supabase.rpc("team_lifecycle", { p_team: teamId });
  return ((data ?? []) as TeamLifecycle[])[0] ?? null;
}

export interface DeletionCheck {
  requested_at: string | null;
  captain_of: { team_id: string; name: string }[];
  /** Teams where money is still open: net > 0 he owes (or holds team money), net < 0 the team owes him. */
  teams: { team_id: string; name: string; balance: number; held: number; net: number }[];
  /** The registered number the confirmation code goes to (own number only). */
  login_phone: string | null;
  /** Set while a fresh confirmation (code or Google) still counts. */
  confirmed_until: string | null;
}

/** What stands in the way of deleting my account. */
export async function getDeletionCheck(supabase: SupabaseClient): Promise<DeletionCheck | null> {
  const { data } = await supabase.rpc("my_deletion_check");
  if (!data) { mustAnswer(); return null; }
  const d = data as DeletionCheck;
  return { ...d, teams: d.teams.map((t) => ({ ...t, balance: Number(t.balance), held: Number(t.held), net: Number(t.net) })) };
}

export interface DeletionRequest { player_id: string; requested_at: string; owes_paise: number; holds_paise: number }

/** Players in this team who asked to delete their account (captain/treasurer only). */
export async function getTeamDeletionRequests(supabase: SupabaseClient, teamId: string): Promise<Map<string, DeletionRequest>> {
  const { data } = await supabase.rpc("team_deletion_requests", { p_team: teamId });
  return new Map(((data ?? []) as DeletionRequest[]).map((r) => [r.player_id, { ...r, owes_paise: Number(r.owes_paise), holds_paise: Number(r.holds_paise) }]));
}

/**
 * Whether this person may start a team / add a match right now. The admin
 * switches creation off for everyone else during testing, and can stop one
 * player starting teams; the database enforces both, this is just to show the
 * right screen.
 */
export async function getCreationAccess(supabase: SupabaseClient) {
  const [{ data: rows }, { data: admin }, { data: mayStart }, { data: stops }, { data: approved }] = await Promise.all([
    supabase.from("app_settings").select("key, on_value"),
    supabase.rpc("is_admin_account"),
    supabase.rpc("can_i_create_teams"),
    supabase.rpc("one_team_stops_me"),
    supabase.rpc("team_start_approved"),
  ]);
  return creationAccess((rows ?? []) as { key: string; on_value: boolean }[], Boolean(admin), (mayStart as boolean | null) ?? null, Boolean(stops), Boolean(approved));
}

export { isArchived } from "@shared/matches";

export interface AdjustmentQuestion {
  id: string; mine: boolean; asker: string; reason: string; answer: string | null; withdrawn: boolean; created_at: string;
}
export interface Adjustment {
  id: string; kind: "extra" | "refund"; amount_paise: number; category: Category; reason: string; paid_by_name: string;
  status: "pending" | "questioned" | "counted" | "cancelled" | "corrected"; counts_from: string; counted_at: string | null;
  corrects: string | null; closed_note: string | null; created_at: string; players: number;
  /** The signed-in player's part, if he shares it. */
  my_part: number | null;
  /** Everyone's part: captain, treasurer and admin only. */
  shares: { name: string; amount_paise: number }[] | null;
  questions: AdjustmentQuestion[];
}

/** A match's extra costs and refunds (players see only their own part and questions). */
export async function getAdjustments(supabase: SupabaseClient, matchId: string): Promise<Adjustment[]> {
  const { data } = await supabase.rpc("match_adjustment_list", { p_match: matchId });
  return ((data ?? []) as Adjustment[]).map((a) => ({
    ...a, amount_paise: Number(a.amount_paise), my_part: a.my_part === null ? null : Number(a.my_part),
    shares: a.shares?.map((x) => ({ ...x, amount_paise: Number(x.amount_paise) })) ?? null,
  }));
}

/** What the team owes each player, per match (captain, treasurer, admin; 11 Dec 2026). */
export async function getOwedBackByMatch(supabase: SupabaseClient, teamId: string): Promise<OwedBack[]> {
  const { data } = await supabase.rpc("team_owed_back_by_match", { p_team: teamId });
  return ((data ?? []) as OwedBack[]).map((o) => ({ ...o, owed_paise: Number(o.owed_paise) }));
}
