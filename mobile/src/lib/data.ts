import type { Doubt } from "@shared/doubts";
import type { TeamStart } from "@shared/team-requests";
import type { ReportMatches } from "@shared/reports";
import type { Category } from "@/components/icons";
import type { AvailabilityQuestion, AvailabilityRow } from "@shared/availability";
import { toPayBacks } from "@shared/pay-back";
import type { MyPart } from "@shared/ticket-share";
import { offlineSafe } from "./net";
import { batches, onlyTeams } from "@shared/batches";
import { todayIST } from "@shared/format";
import { toProgressMap, type MatchLite, type MatchProgress } from "@shared/matches";
import {
  byName, collectorOf, collectSummary, creationAccess, homeSummary, isScheduled, roleOf, sameNameLabels, teamsSharingAName, toDuesRows, toMyDues,
  lastPlayed, type DuesRow, type MyDues, type Role,
} from "@shared/teams";
import type { PlayerType } from "@shared/profile";
import type { MatchExpense, MatchParticipant, MatchShare, PayDetail } from "@shared/match-view";
import { leftToPay, payPosition, teamPaymentsView, type PaidFor, type PaymentRow } from "@shared/payments";
import type { OpenMatch } from "@shared/upi";
import { dedupeActivity, getAdminActivity, getAdminAttention, getAdminMatches, getAdminOverview, getAdminPlayers, getAdminTeams, PER_PAGE, type AdminAttention, type AdminPlayer, type PlayerSort } from "@shared/admin";
import { describeActivity } from "@shared/admin-activity";
import { api } from "./api";
import { oneByOne, oneTrip, type Asker } from "./one-trip";
import { supabase } from "./supabase";
import { proofLinks } from "./proof";
import { proofStatus } from "@shared/proof";
import type { OpenDue } from "@shared/record";
import type { OwedBack } from "@shared/dues-by-match";

/**
 * The app's reads: the same database functions and tables as the website's pages
 * (see docs/MOBILE-API.md). Every read goes through the player's own login, so the
 * database's rules decide what comes back.
 */

export interface Team {
  id: string;
  name: string;
  captain_id: string;
  treasurer_id: string | null;
  logo_url: string | null;
  closed_at: string | null;
  auto_reminders?: boolean;
  /** "T-K7Q2M" at the bottom of the team screen (4p, W4 item 7). */
  short_id?: string | null;
}

export interface RosterRow {
  player_id: string;
  full_name: string;
  avatar_url: string | null;
  verified: boolean;
  member_status: "active" | "removed";
  role: Role;
  upi_id: string | null;
  phone: string | null;
  player_types: PlayerType[];
  pay_grade: string | null;
  dues_count: number;
  /** Captain/treasurer only: false when WhatsApp messages to this number keep failing. */
  whatsapp_ok?: boolean | null;
}

/** A money dispute about this team, raised by one of its players (team_disputes). */
export interface TeamDispute {
  id: string; target_kind: "payment" | "match" | "player"; reason: string; note: string | null;
  status: "open" | "looking" | "resolved" | "dismissed" | "withdrawn"; resolution: string | null;
  created_at: string; closed_at: string | null; reporter_name: string; label: string | null;
}

/** How many more players the captain can add (add_player_allowance; security round, group 2). */
export interface AddAllowance {
  team_max: number; team_count: number; hour_left: number; day_left: number; paused_until: string | null;
}

export interface ActivityRow {
  kind: "due" | "in_review" | "paid" | "not_received" | "paid_back" | "to_approve" | "waived" | "reduced";
  at: string;
  team_id: string;
  team_name: string;
  match_id: string | null;
  title: string | null;
  amount_paise: number;
  method: string | null;
  pay_app: string | null;
  who: string | null;
  /** Waived/reduced fees: the reason. */
  note?: string | null;
}

export interface Announcement { id: string; title: string; body: string }

const TEAM_COLS = "id, name, captain_id, treasurer_id, logo_url, closed_at";
const MATCH_COLS = "id, team_id, match_date, opponent, venue, status, finalized_at";

/**
 * Who you are, asked once per login and remembered while the app runs (it never changes
 * for a login), so screens don't wait for an extra trip to the database before their own reads.
 * The login itself is read from the phone, not the network.
 */
function once<T>(fn: () => Promise<T>) {
  let cache: { uid: string; value: Promise<T> } | null = null;
  return async (packed?: { value: T }): Promise<T> => {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user.id ?? "";
    // Just came with a screen's packet: remembered for the others too.
    if (packed && packed.value !== null && packed.value !== undefined) cache = { uid, value: Promise.resolve(packed.value) };
    if (!cache || cache.uid !== uid) {
      const value = fn();
      cache = { uid, value };
      // A failed or empty answer is asked again next time.
      value.then((v) => { if ((v === null || v === undefined) && cache?.value === value) cache = null; }, () => { if (cache?.value === value) cache = null; });
    }
    return cache.value;
  };
}

const askMe = once(async () => ((await supabase.rpc("me")).data as string | null) ?? null);
const me = async (db: Asker = oneByOne) => askMe(db.has("me") ? { value: (await db.rpc("me")).data as string | null } : undefined);
/** The admin's own account (not "unlocked"; that's is_admin, asked fresh each time). */
const askAdminAccount = once(async () => {
  const r = await supabase.rpc("is_admin_account");
  return r.error ? null : r.data === true;   // null: ask again next time
});
const adminAccount = async (db: Asker = oneByOne) =>
  askAdminAccount(db.has("is_admin_account") ? { value: (await db.rpc("is_admin_account")).data === true } : undefined);

async function myTeams(myId: string | null, db: Asker = oneByOne) {
  const { data } = await db.read("teams", () => supabase.from("teams").select(TEAM_COLS).order("name"));
  return ((data ?? []) as Team[]).map((t) => ({ ...t, role: roleOf(t, myId) }));
}

async function loadAccessRaw(db: Asker = oneByOne) {
  const [{ data: rows }, admin, { data: mayStart }, { data: stops }, { data: approved }] = await Promise.all([
    db.read("app_settings", () => supabase.from("app_settings").select("key, on_value")),
    adminAccount(db),
    db.rpc("can_i_create_teams"),
    // One team per captain (W29) and team requests (W30), as the website's getCreationAccess.
    db.rpc("one_team_stops_me"),
    db.rpc("team_start_approved"),
  ]);
  return creationAccess((rows ?? []) as { key: string; on_value: boolean }[], admin === true, (mayStart as boolean | null) ?? null, Boolean(stops), Boolean(approved));
}

/** Start a team (src/app/teams/new/page.tsx): where his request stands (W30) and the players-per-team limit. */
async function loadNewTeamRaw() {
  const [access, { data: start }, { data: max }] = await Promise.all([
    loadAccess(), supabase.rpc("my_team_start"), supabase.rpc("default_team_max")]);
  return { access, start: (start ?? null) as TeamStart | null, maxPlayers: (max as number | null) ?? 30 };
}
export const loadNewTeam = offlineSafe(loadNewTeamRaw);

/** Home (src/app/dashboard/page.tsx). */
async function loadHomeRaw() {
  // As the website's Home (src/app/dashboard/page.tsx, Under Lights, 29 Dec 2026): the same data, asked the same way.
  const today = todayIST();
  const db = await oneTrip("home");
  const myId = await me(db);
  const teamsP = myTeams(myId, db);
  // My teams' matches and payments only: without that the database checks every row in the app (28 Dec 2026).
  const idsP = teamsP.then((ts) => ts.map((t) => t.id));
  // Who plays in these few matches, asked afterwards: with the list itself, the database reads every match's players.
  type WithPlayers = MatchLite & { match_participants: { player_id: string }[] };
  const withPlayers = async ({ data }: { data: unknown }): Promise<WithPlayers[]> => {
    const list = (data ?? []) as MatchLite[];
    if (list.length === 0) return [];
    const { data: rows } = await db.read("match_players", () => supabase.from("match_participants").select("match_id, player_id").in("match_id", list.map((m) => m.id)));
    const all = (rows ?? []) as { match_id: string; player_id: string }[];
    return list.map((m) => ({ ...m, match_participants: all.filter((p) => p.match_id === m.id) }));
  };
  const duesP = db.rpc("player_dues").then((r) => toMyDues(r.data));
  const recentP = idsP.then((ids) => db.read("matches_past", () => onlyTeams(supabase.from("matches").select(MATCH_COLS), ids).lte("match_date", today)
    .order("match_date", { ascending: false }).order("created_at", { ascending: false }).limit(10))).then(withPlayers)
    .then((ms) => ms.filter((m) => !isScheduled(m, today)));
  // Team by team: how much of each match is paid (asked once per team).
  const progressAsked = new Map<string, Promise<Map<string, MatchProgress>>>();
  const progressOf = (teamId: string) => {
    if (!progressAsked.has(teamId)) {
      progressAsked.set(teamId, Promise.resolve(db.rpc("team_match_progress", { p_team: teamId })).then((r) => toProgressMap(r.data) as Map<string, MatchProgress>));
    }
    return progressAsked.get(teamId)!;
  };
  // Matches he plays in, or any match of a team he runs (owner, 7 Dec 2026).
  const mineOnly = (rows: WithPlayers[], managedIds: Set<string>) => rows
    .filter((m) => managedIds.has(m.team_id) || (m.match_participants ?? []).some((x) => x.player_id === myId));
  const managedOf = <T extends Team & { role: Role }>(ts: T[]) => ts.filter((t) => t.role !== "player" && !t.closed_at);

  const [profile, teams, dues, upcoming, recent, { data: claimed }, { data: questioned }, { data: notice }, { data: activity },
    access, { data: asked }, collecting, rosters, sameName, lastProgress, owingProgress] = await Promise.all([
    myId ? db.read("profile", () => supabase.from("profiles").select("id, full_name, avatar_url, pay_grade, history_consent_at").eq("id", myId).single()).then((r) => r.data) : null,
    teamsP,
    duesP,
    idsP.then((ids) => db.read("matches_soon", () => onlyTeams(supabase.from("matches").select(MATCH_COLS), ids).gte("match_date", today).order("match_date")
      .order("created_at", { ascending: false }).limit(10))).then(withPlayers),
    recentP,
    teamsP.then((ts) => db.read("claimed", () => onlyTeams(supabase.from("payments").select("team_id"), managedOf(ts).map((t) => t.id)).eq("status", "claimed"))),
    db.rpc("my_questioned_adjustments"),
    db.rpc("current_announcement", { p_place: "home" }),
    db.rpc("my_activity", { p_limit: 6, p_waivers: true }),
    loadAccessRaw(db),
    // Teams I've asked to join (W27), still waiting for the captain.
    db.rpc("my_join_requests"),
    // Captains and treasurers: what each team's players still owe, as on the team page.
    teamsP.then((ts) => Promise.all(managedOf(ts).map(async (t) => ({ team: t, ...collectSummary(await teamDues(t.id, db), collectorOf(t)) })))),
    // How many players and who collects, for the first few teams and any team that owes him (who pays him back).
    Promise.all([teamsP, duesP]).then(async ([ts, ds]) => {
      const { active, rows } = homeSummary(ds, ts, myId);
      const ids = [...new Set([...active.slice(0, 4), ...rows.filter((r) => r.owedToMe > 0 && !r.collects)].map((r) => r.team_id))];
      return new Map(await Promise.all(ids.map(async (id) =>
        [id, ((await db.rpc("team_roster", { p_team: id })).data ?? []) as { player_id: string; full_name: string; member_status: string }[]] as const)));
    }),
    // Two of my teams with the same name say whose they are (W31).
    teamsP.then((ts) => sameNamesOf(ts, myId, db)),
    // The last match: his share, and how many have paid.
    Promise.all([teamsP, recentP]).then(async ([ts, rec]) => {
      const m = mineOnly(rec, new Set(managedOf(ts).map((t) => t.id)))[0];
      return m?.status === "finalized" ? (await progressOf(m.team_id)).get(m.id) : undefined;
    }),
    // Which match(es) each debt is for (the first few teams).
    Promise.all([teamsP, duesP]).then(([ts, ds]) => {
      const { owing } = homeSummary(ds, ts, myId);
      return Promise.all(owing.slice(0, 4).map(async (t) => [t.team_id, await progressOf(t.team_id)] as const)).then((l) => new Map(l));
    }),
  ]);
  const managed = managedOf(teams);
  const managedIds = new Set(managed.map((t) => t.id));
  const inReview = new Map<string, number>();
  for (const r of (claimed ?? []) as { team_id: string }[]) {
    if (managedIds.has(r.team_id)) inReview.set(r.team_id, (inReview.get(r.team_id) ?? 0) + 1);
  }
  const strip = ({ match_participants: _p, ...m }: WithPlayers) => m as MatchLite;
  const nextRow = mineOnly(upcoming, managedIds).find((m) => isScheduled(m, today));
  const lastRow = mineOnly(recent, managedIds)[0];
  return {
    myId,
    profile: profile as { id: string; full_name: string; avatar_url: string | null; pay_grade: string | null; history_consent_at: string | null } | null,
    teams,
    managed,
    dues,
    inReview,
    /** Only a match still to be played (`isScheduled`); none scheduled, no Next Match. */
    next: nextRow ? { ...strip(nextRow), players: nextRow.match_participants.length } : null,
    last: lastRow ? { ...strip(lastRow), players: lastRow.match_participants.length } : null,
    lastProgress,
    owingProgress,
    recentMatches: recent.map(strip),
    collecting,
    rosters,
    sameName,
    joinRequests: (asked ?? []) as { team_name: string; logo_url: string | null }[],
    questioned: (questioned ?? []) as { match_id: string; team_name: string; reason: string }[],
    announcement: ((notice ?? []) as Announcement[])[0] ?? null,
    activity: ((activity ?? []) as ActivityRow[]).map((r) => ({ ...r, amount_paise: Number(r.amount_paise) })),
    access,
    // Who's playing (W28), while the admin has it on.
    playing: access.availabilityOpen ? await loadAvailability(undefined, db) : [],
  };
}

/** Open "Who's playing" questions with my own answer (my_availability): one team, or all of mine. */
export async function loadAvailability(teamId?: string, db: Asker = oneByOne): Promise<AvailabilityRow[]> {
  const { data } = await db.rpc("my_availability", { p_team: teamId ?? null });
  return ((data ?? []) as AvailabilityRow[]).map((q) => ({ ...q, in_count: Number(q.in_count), out_count: Number(q.out_count),
    maybe_count: Number(q.maybe_count), waiting_count: Number(q.waiting_count), needed: Number(q.needed) }));
}

/** One question with everyone's answer. Not found: not his team, a wrong link, or switched off. */
export async function loadAvailabilityQuestion(id: string): Promise<AvailabilityQuestion> {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return { found: false };
  const { data, error } = await supabase.rpc("availability_question", { p_question: id });
  if (error) throw new Error("Could not load who's playing");
  return (data ?? { found: false }) as AvailabilityQuestion;
}

/** Two of my teams with the same name say whose they are (W31): asks for the captain's name only for those. */
async function sameNamesOf(ts: Awaited<ReturnType<typeof myTeams>>, myId: string | null, db: Asker = oneByOne) {
  const ask = teamsSharingAName(ts).filter((t) => t.captain_id !== myId);
  const found = await Promise.all(ask.map(async (t) => {
    const { data } = await db.rpc("team_roster", { p_team: t.id });
    const cap = ((data ?? []) as { player_id: string; full_name: string }[]).find((r) => r.player_id === t.captain_id);
    return cap ? [[t.id, cap.full_name] as const] : [];
  }));
  return sameNameLabels(ts, new Map(found.flat()), myId);
}

/** Teams tab (src/app/teams/(tab)/page.tsx). */
async function loadTeamsRaw() {
  const myId = await me();
  const teamsP = myTeams(myId);
  const [teams, { data: members }, access, { data: dues }, sameName] = await Promise.all([
    teamsP,
    teamsP.then((ts) => onlyTeams(supabase.from("team_members").select("team_id, status"), ts.map((t) => t.id))),
    loadAccess(),
    supabase.rpc("player_dues"),
    teamsP.then((ts) => sameNamesOf(ts, myId)),
  ]);
  const counts = new Map<string, number>();
  for (const m of (members ?? []) as { team_id: string; status: string }[]) {
    if (m.status === "active") counts.set(m.team_id, (counts.get(m.team_id) ?? 0) + 1);
  }
  return { myId, teams, counts, access, dues: toMyDues(dues), sameName };
}

async function roster(teamId: string, db: Asker = oneByOne): Promise<RosterRow[]> {
  const { data } = await db.rpc("team_roster", { p_team: teamId });
  // Current players first, then former; each A to Z by name.
  return ((data ?? []) as RosterRow[])
    .map((r) => ({ ...r, dues_count: Number(r.dues_count) }))
    .sort((a, b) => (a.member_status === b.member_status ? 0 : a.member_status === "active" ? -1 : 1) || byName(a.full_name, b.full_name));
}

async function teamRow(teamId: string, db: Asker = oneByOne): Promise<Team | null> {
  const { data } = await db.read("team", () => supabase.from("teams").select(`${TEAM_COLS}, auto_reminders, short_id`).eq("id", teamId).maybeSingle());
  return (data as Team | null) ?? null;
}

async function teamDues(teamId: string, db: Asker = oneByOne): Promise<DuesRow[]> {
  const { data, error } = await db.rpc("team_dues", { p_team: teamId });
  return error ? [] : toDuesRows(data);
}

/** The team screen (src/app/teams/[id]/page.tsx). */
async function loadTeamRaw(teamId: string) {
  const db = await oneTrip("team", teamId);
  // One round: the totals start as soon as the match list arrives, the team's dues as soon as we know the role.
  const teamP = teamRow(teamId, db);
  const meP = me(db);
  const matchesP = db.read("matches", () => supabase.from("matches").select("id, team_id, match_date, opponent, venue, status, finalized_at, first_finalized_at, archived_at")
    .eq("team_id", teamId).order("match_date", { ascending: false }).order("created_at", { ascending: false }))
    .then((r) => (r.data ?? []) as MatchLite[]);
  const idsP = matchesP.then((ms) => ms.map((m) => m.id));
  const managerP = Promise.all([teamP, meP]).then(([t, id]) => !!t && roleOf(t, id) !== "player");
  const [team, myId, players, matches, { data: dues }, access, teamDuesRows, totals, mine, { data: progress }, openDues, owedBack] = await Promise.all([
    teamP, meP, roster(teamId, db), matchesP,
    db.rpc("player_dues"),
    loadAccessRaw(db),
    Promise.all([teamP, meP]).then(([t, id]) => (t && roleOf(t, id) !== "player" ? teamDues(teamId, db) : ([] as DuesRow[]))),
    idsP.then((ids) => matchTotals(ids, db)),
    Promise.all([meP, idsP]).then(([id, ids]) => (id ? myShares(id, ids, db) : new Map<string, MyPart>())),
    db.rpc("team_match_progress", { p_team: teamId }),
    // Dues by match (W14): what each player owes, and is owed, per match (captain/treasurer only).
    managerP.then(async (m) => (m ? (((await db.rpc("team_open_dues", { p_team: teamId })).data ?? []) as OpenDue[])
      .map((x) => ({ ...x, amt: Number(x.amt), left_paise: Number(x.left_paise), review_paise: Number(x.review_paise) })) : [] as OpenDue[])),
    managerP.then((m) => (m ? owedBackByMatch(teamId, db) : [] as OwedBack[])),
  ]);
  if (!team) return null;
  // Waiting to be let in through the join link (W27): the captain only.
  const joinRequests = roleOf(team, myId) === "captain" && !team.closed_at
    ? (((await db.rpc("team_join_requests_list", { p_team: teamId })).data ?? []) as unknown[]).length : 0;
  const role = roleOf(team, myId);
  const manager = role !== "player";
  const myRow = toMyDues(dues).find((d: MyDues) => d.team_id === teamId);
  // Players see only the matches they played in; the captain and treasurer see all (4p, W3 item 1).
  let shownMatches = matches;
  if (!manager && myId && db.has("my_matches")) {
    shownMatches = matches.filter((m) => mine.get(m.id)?.played);
  } else if (!manager && myId) {
    const { data: playedRows } = await supabase.from("match_participants").select("match_id, matches!inner(team_id)")
      .eq("player_id", myId).eq("matches.team_id", teamId);
    const played = new Set(((playedRows ?? []) as { match_id: string }[]).map((r) => r.match_id));
    shownMatches = matches.filter((m) => played.has(m.id));
  }
  // Who's playing (W28): open questions for this team, while the admin has it on.
  const playing = access.availabilityOpen && !team.closed_at ? await loadAvailability(teamId, db) : [];
  return {
    team, myId, role, manager, roster: players, matches: shownMatches, myRow, access, playing,
    collector: collectorOf(team),
    dues: teamDuesRows,
    totals,
    mine,
    progress: toProgressMap(progress) as Map<string, MatchProgress>,
    openDues, owedBack, joinRequests,
  };
}

async function matchTotals(ids: string[], db: Asker = oneByOne) {
  const totals = new Map<string, number>();
  if (ids.length === 0) return totals;
  // In the packet: one line per match, added up already.
  const asked = db.has("expense_totals") ? [await db.packed("expense_totals")]
    : await Promise.all(batches(ids).map((some) => supabase.from("expenses").select("match_id, amount_paise").in("match_id", some)));
  for (const e of asked.flatMap((r) => r.data ?? []) as { match_id: string; amount_paise: number }[]) {
    totals.set(e.match_id, (totals.get(e.match_id) ?? 0) + Number(e.amount_paise));
  }
  return totals;
}

/** My part in each match: my share, whether I played, waived or reduced (website `getMySharesByMatch`, for "Your Share" on a ticket). */
async function myShares(myId: string, ids: string[], db: Asker = oneByOne) {
  const mine = new Map<string, MyPart>();
  if (ids.length === 0) return mine;
  const asked = db.has("my_shares") ? [[await db.packed("my_shares"), await db.packed("my_matches")]] : await Promise.all(batches(ids).map((some) => Promise.all([
    supabase.from("expense_shares").select("amount_paise, adjustment, expenses!inner(match_id)").eq("player_id", myId).in("expenses.match_id", some),
    supabase.from("match_participants").select("match_id, waived").eq("player_id", myId).in("match_id", some),
  ])));
  const of = (id: string) => {
    const part = mine.get(id) ?? { paise: 0, played: false, waived: false, someWaived: false, reduced: false };
    mine.set(id, part);
    return part;
  };
  for (const p of asked.flatMap(([, x]) => x.data ?? []) as { match_id: string; waived: boolean }[]) Object.assign(of(p.match_id), { played: true, waived: p.waived });
  for (const row of asked.flatMap(([x]) => x.data ?? []) as unknown as { amount_paise: number; adjustment: string; expenses: { match_id: string } }[]) {
    const part = of(row.expenses.match_id);
    part.paise += Number(row.amount_paise);
    if (row.adjustment === "fixed") part.reduced = true;
    if (row.adjustment === "waived") part.someWaived = true;
  }
  return mine;
}

export interface FormerPlayer {
  player_id: string; full_name: string; deleted: boolean; left_at: string | null; matches: number; owes_paise: number; owed_paise: number;
}
export interface DeletionRequest { player_id: string; requested_at: string; owes_paise: number; holds_paise: number }
export interface Lifecycle {
  finalized: number; drafts: number; payments: number; transfers: number; unsettled: number; in_review: number; holding: number;
  closed_at: string | null;
}

/** The team profile / squad (src/app/teams/[id]/players/page.tsx). */
async function loadSquadRaw(teamId: string) {
  const db = await oneTrip("squad", teamId);
  // One round, not three: each part asks as soon as it knows whether this player may see it.
  const teamP = teamRow(teamId, db);
  const meP = me(db);
  const roleP = Promise.all([teamP, meP]).then(([t, id]) => (t ? roleOf(t, id) : "player"));
  const ifManager = <T,>(fn: () => PromiseLike<T>, none: T) => roleP.then((r) => (r !== "player" ? fn() : none));
  const ifCaptain = <T,>(fn: () => PromiseLike<T>, none: T) => roleP.then((r) => (r === "captain" ? fn() : none));
  const leavingP = ifManager(() => db.rpc("team_deletion_requests", { p_team: teamId }).then((r) => (r.data ?? []) as DeletionRequest[]), [] as DeletionRequest[]);
  // Who can cover each write-off: players who played the match(es) still unpaid.
  const coverP = Promise.all([roleP, leavingP]).then(async ([r, leaving]) => {
    const options = new Map<string, { player_id: string; full_name: string }[]>();
    if (r !== "captain") return options;
    await Promise.all(leaving.filter((l) => Number(l.owes_paise) > 0).map(async (l) => {
      const { data } = await db.rpc("write_off_cover_options", { p_team: teamId, p_player: l.player_id });
      options.set(l.player_id, (data ?? []) as { player_id: string; full_name: string }[]);
    }));
    return options;
  });
  const [team, myId, role, players, notReceivedRows, dues, life, leaving, former, allowance, lastSeenRows, coverOptions, join, access] = await Promise.all([
    teamP, meP, roleP,
    roster(teamId, db),
    ifManager(() => db.read("not_received", () => supabase.from("payments").select("player_id").eq("team_id", teamId).eq("not_received", true)).then((r) => r.data), [] as unknown[] | null),
    ifManager(() => teamDues(teamId, db), [] as DuesRow[]),
    ifCaptain(() => db.rpc("team_lifecycle", { p_team: teamId }).then((r) => ((r.data ?? []) as Lifecycle[])[0] ?? null), null as Lifecycle | null),
    leavingP,
    db.rpc("team_former_players", { p_team: teamId }).then((r) => (r.data ?? []) as FormerPlayer[]),
    Promise.all([roleP, teamP]).then(([r, t]) => (r === "captain" && t && !t.closed_at
      ? db.rpc("add_player_allowance", { p_team: teamId }).then((x) => (x.data as AddAllowance | null) ?? null)
      : null)),
    // Empty unless the admin's "Captains and treasurers can see Last seen" switch is on (the database decides).
    ifManager(() => db.rpc("team_last_seen", { p_team: teamId }).then((r) => (r.data ?? []) as { player_id: string; last_seen: string | null }[]),
      [] as { player_id: string; last_seen: string | null }[]),
    coverP,
    // Team join link (W27, APP-ROUND 16): the captain's link and who's waiting to be let in.
    Promise.all([roleP, teamP]).then(async ([r, t]) => {
      if (r !== "captain" || !t || t.closed_at) return null;
      const [{ data: link }, { data: requests }] = await Promise.all([
        db.rpc("team_join_link", { p_team: teamId }), db.rpc("team_join_requests_list", { p_team: teamId })]);
      return { link: ((link ?? []) as { token: string; expires_at: string }[])[0] ?? null, requests: (requests ?? []) as JoinRequest[] };
    }),
    loadAccessRaw(db),
  ]);
  if (!team) return null;
  const manager = role !== "player";
  const captain = role === "captain";
  const lastSeen = new Map(lastSeenRows.filter((r) => r.last_seen).map((r) => [r.player_id, r.last_seen as string]));
  const notReceived = new Map<string, number>();
  for (const r of (notReceivedRows ?? []) as { player_id: string }[]) notReceived.set(r.player_id, (notReceived.get(r.player_id) ?? 0) + 1);
  return {
    team, myId, role, manager, captain, roster: players, notReceived, dues, life, coverOptions, allowance, lastSeen, join, access,
    leaving: new Map(leaving.map((l) => [l.player_id, { ...l, owes_paise: Number(l.owes_paise), holds_paise: Number(l.holds_paise) }])),
    former: former.map((f) => ({ ...f, owes_paise: Number(f.owes_paise), owed_paise: Number(f.owed_paise) })),
  };
}

/** Someone who asked to join through the team's link (team_join_requests_list). The number comes masked. */
export interface JoinRequest {
  id: string; full_name: string; avatar_url: string | null; phone_masked: string; played_before: boolean; asked_at: string;
}

export interface ProfileData {
  id: string;
  full_name: string;
  avatar_url: string | null;
  player_types: PlayerType[];
  pay_grade: string | null;
  dues_count: number;
  on_time_pct: number | null;
  avg_days_to_pay: number | null;
  deletion_requested_at: string | null;
  /** Your own real UPI ID (decrypted for you), or null. */
  upi_full: string | null;
  /** How others see it. */
  upi_masked: string | null;
  phone: string | null;
  email: string | null;
  email_confirmed: boolean;
  streak: number;
  upi: { code_needed?: boolean; confirmed?: boolean };
  /** An email waiting for its confirmation link to be tapped. */
  email_pending: string | null;
  /** my_email_trust: a fresh WhatsApp code, when the email can change the number, when it can change again. */
  email_trust: { fresh?: boolean; trusted_from?: string | null; next_allowed?: string | null };
  /** This is the admin's account (shows the Admin card). */
  is_admin: boolean;
}

/** The website's switch: adding an email is on (/api/v1/me). Its own read, so Profile never waits for the server. */
async function loadEmailVerifyRaw() {
  const r = await api<{ playerId: string | null; emailVerify?: boolean }>("/api/v1/me");
  return "emailVerify" in r && r.emailVerify === true;
}

/** Profile (src/app/profile/(tab)/page.tsx). */
async function loadProfileRaw(): Promise<ProfileData | null> {
  const myId = await me();
  if (!myId) return null;
  const [{ data: p }, { data: priv }, { data: user }, { data: streak }, { data: upi }, { data: trust }, isAdmin] = await Promise.all([
    supabase.from("profiles")
      .select("id, full_name, upi_id, avatar_url, player_types, pay_grade, dues_count, on_time_pct, avg_days_to_pay, deletion_requested_at")
      .eq("id", myId).single(),
    supabase.rpc("my_private_details"),
    supabase.auth.getUser(),
    supabase.rpc("my_on_time_streak"),
    supabase.rpc("my_upi_status"),
    supabase.rpc("my_email_trust"),
    adminAccount(),
  ]);
  if (!p) return null;
  const own = ((priv ?? []) as { phone: string | null; upi_id: string | null }[])[0];
  return {
    ...(p as Omit<ProfileData, "upi_full" | "upi_masked" | "phone" | "email" | "email_confirmed" | "streak" | "upi" | "email_pending" | "email_trust" | "is_admin">),
    dues_count: Number(p.dues_count ?? 0),
    upi_full: own?.upi_id ?? null,
    upi_masked: (p as { upi_id: string | null }).upi_id,
    phone: user.user?.phone || own?.phone || null,
    email: user.user?.email || null,
    email_confirmed: !!user.user?.email_confirmed_at,
    streak: typeof streak === "number" ? streak : 0,
    upi: (upi ?? {}) as { code_needed?: boolean; confirmed?: boolean },
    email_pending: user.user?.new_email || null,
    email_trust: (trust ?? {}) as ProfileData["email_trust"],
    is_admin: isAdmin === true,
  };
}

export interface BellStatus { unread: number; newestAnnouncement: string | null; unseenAnnouncement: boolean }

async function loadBellRaw(): Promise<BellStatus | null> {
  const { data, error } = await supabase.rpc("my_bell_status");
  if (error) throw new Error(error.message);
  const row = ((data ?? []) as { unread: number; newest_announcement: string | null; unseen_announcement?: boolean | null }[])[0];
  return row ? { unread: Number(row.unread) || 0, newestAnnouncement: row.newest_announcement, unseenAnnouncement: row.unseen_announcement === true } : null;
}

/** A teammate's Form card (4z; website PlayerName): teammates only, never phone, UPI ID or email. */
export interface PlayerCardData {
  full_name: string; avatar_url: string | null; player_types: string[] | null; pay_grade: string | null;
  dues_count: number; on_time_pct: number | null; avg_days_to_pay: number | null; streak: number | null;
  /** In this team: his role, whether he has logged in, and when he last played. */
  role?: string; verified?: boolean; last_played?: string | null;
}

async function loadPlayerCardRaw(teamId: string, playerId: string): Promise<PlayerCardData | null> {
  const today = todayIST();
  const [{ data, error }, { data: roster }, { data: played }] = await Promise.all([
    supabase.rpc("player_card", { p_team: teamId, p_player: playerId }),
    supabase.rpc("team_roster", { p_team: teamId }),
    // This team's matches only (the database shows them to teammates). A few rows: today's may not be played yet.
    supabase.from("matches").select("match_date, status, match_participants!inner(player_id)")
      .eq("team_id", teamId).eq("match_participants.player_id", playerId).lte("match_date", today)
      .order("match_date", { ascending: false }).limit(5),
  ]);
  if (error) throw new Error(error.message);
  const row = ((data ?? []) as PlayerCardData[])[0];
  const mine = ((roster ?? []) as RosterRow[]).find((r) => r.player_id === playerId);
  return row ? { ...row, dues_count: Number(row.dues_count) || 0, role: mine?.role, verified: mine?.verified, last_played: lastPlayed(played ?? [], today) } : null;
}

export interface NotificationItem { id: string; kind: string; title: string; body: string; created_at: string; read_at: string | null }
export interface NewsItem { id: string; title: string; body: string; created_at: string; showing: boolean; seen?: boolean }

/** The Activity screen (4p, W4 item 6; website /activity): 30 money events at a time, older than `before`. */
export const ACTIVITY_PAGE = 30;
async function loadActivityRaw(before: string | null): Promise<ActivityRow[]> {
  const { data, error } = await supabase.rpc("my_activity", { p_limit: ACTIVITY_PAGE, p_waivers: true, p_before: before });
  if (error) throw new Error(error.message);
  return ((data ?? []) as ActivityRow[]).map((r) => ({ ...r, amount_paise: Number(r.amount_paise) }));
}

async function loadNotificationsRaw() {
  const [{ data: rows }, { data: news }] = await Promise.all([
    supabase.from("notifications").select("id, kind, title, body, created_at, read_at").order("created_at", { ascending: false }).limit(100),
    supabase.rpc("recent_announcements"),
  ]);
  // Up to 10 announcements from the last 90 days (the database decides), each with whether this player has seen it.
  return { items: (rows ?? []) as NotificationItem[], announcements: (news ?? []) as NewsItem[] };
}

// Matches (slice 3)

const MATCH_FULL = "id, team_id, match_date, opponent, venue, status, finalized_at, first_finalized_at, archived_at, short_id";

/** Whether to show the round "+" (new match): captain or treasurer of an open team (TabBar.tsx on the website). */
async function loadManagesTeamRaw() {
  const [myId, { data }] = await Promise.all([me(), supabase.from("teams").select("captain_id, treasurer_id").is("closed_at", null)]);
  return !!myId && ((data ?? []) as { captain_id: string; treasurer_id: string | null }[]).some((t) => t.captain_id === myId || t.treasurer_id === myId);
}

/**
 * The "+" menu and chooser (website TabBar + src/app/new/page.tsx): the teams you run, which have played a match (Repeat last
 * match) and how many open "Who's playing" questions each has (3 at a time).
 */
async function loadNewMatchChooserRaw() {
  const myId = await me();
  const [teams, access] = await Promise.all([myTeams(myId), loadAccess()]);
  const managed = teams.filter((t) => !t.closed_at && t.role !== "player");
  const ids = managed.map((t) => t.id);
  const [{ data: played }, asked] = await Promise.all([
    ids.length ? supabase.from("teams").select("id, matches(id)").in("id", ids).limit(1, { referencedTable: "matches" }) : Promise.resolve({ data: [] }),
    access.availabilityOpen && managed.some((t) => t.role === "captain") ? loadAvailability() : Promise.resolve([] as AvailabilityRow[]),
  ]);
  const hasMatch = new Set(((played ?? []) as { id: string; matches: { id: string }[] }[]).filter((t) => t.matches.length > 0).map((t) => t.id));
  const today = todayIST();
  return {
    managed: managed.map((t) => ({ ...t, played: hasMatch.has(t.id), asking: asked.filter((q) => q.team_id === t.id && q.match_date >= today).length })),
    access,
  };
}

/**
 * New match (src/app/teams/[id]/matches/new/page.tsx): the squad and who played last time. `repeat` (APP-ROUND 15): last match's
 * ground and the costs Everyone shared, too, never waivers, reduced fees, who paid, food for some, or anything added after archiving.
 * `from` (W28): an open "Who's playing" question of this team, its details and the In players.
 */
async function loadNewMatchRaw(teamId: string, opts: { repeat?: boolean; from?: string | null } = {}) {
  const myId = await me();
  const [team, access, players, { data: last }, asked] = await Promise.all([
    teamRow(teamId), loadAccess(), roster(teamId),
    supabase.from("matches").select("id, opponent, venue, match_date, match_participants(player_id)").eq("team_id", teamId)
      .order("match_date", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    opts.from ? loadAvailabilityQuestion(opts.from) : Promise.resolve(null),
  ]);
  if (!team) return null;
  const active = players.filter((r) => r.member_status === "active");
  const ids = new Set(active.map((r) => r.player_id));
  const lastRow = last as { id: string; opponent: string | null; venue: string | null; match_participants: { player_id: string }[] } | null;
  const lastPlayers = (lastRow?.match_participants ?? []).map((p) => p.player_id).filter((p) => ids.has(p));
  const from = asked?.found && asked.team_id === teamId && asked.state === "open" && asked.is_manager ? asked : null;
  const repeat = !!opts.repeat && !from && !!lastRow;
  const { data: costs } = repeat
    ? await supabase.from("expenses").select("id, category, description, amount_paise").eq("match_id", lastRow!.id).eq("split_type", "all")
        .is("adjustment_id", null).is("cover_for", null).order("created_at").order("id").limit(20)
    : { data: null };
  return {
    team, access, players: active, lastPlayers, lastLabel: lastRow?.opponent ? `vs ${lastRow.opponent}` : "last match", myId,
    hasLast: !!lastRow, lastVenue: lastRow?.venue ?? "", repeat, from,
    lastCosts: ((costs ?? []) as { id: string; category: Category; description: string | null; amount_paise: number }[])
      .map((x) => ({ ...x, amount_paise: Number(x.amount_paise) })),
  };
}

export interface AdjustmentQuestion {
  id: string; mine: boolean; asker: string; reason: string; answer: string | null; withdrawn: boolean; created_at: string;
}
export interface MatchAdjustment {
  id: string; kind: "extra" | "refund"; amount_paise: number; category: string; reason: string; paid_by_name: string;
  status: "pending" | "questioned" | "counted" | "cancelled" | "corrected"; counts_from: string; counted_at: string | null; corrects: string | null;
  closed_note: string | null; created_at: string; players: number;
  /** The signed-in player's part, if he shares it. */
  my_part: number | null;
  /** Everyone's part: captain, treasurer and admin only. */
  shares: { name: string; amount_paise: number }[] | null;
  questions: AdjustmentQuestion[];
}

/** One match (src/app/matches/[id]/page.tsx and its edit and cost pages). */
async function loadMatchRaw(matchId: string) {
  const db = await oneTrip("match", matchId);
  const [{ data: m }, myId, { data: parts }, { data: exps }, { data: proofRows }] = await Promise.all([
    db.read("match", () => supabase.from("matches").select(MATCH_FULL).eq("id", matchId).maybeSingle()),
    me(db),
    db.read("participants", () => supabase.from("match_participants").select("player_id, waived, waive_reason, unwaive_reason, unwaived_at").eq("match_id", matchId)),
    db.read("expenses", () => supabase.from("expenses").select("id, match_id, amount_paise, category, description, paid_by, split_type, created_at, adjustment_id")
      .eq("match_id", matchId).order("created_at")),
    // Section T2: "View screenshot" on a paid line (the player his own; captain/treasurer everyone's).
    db.rpc("match_proofs", { p_match: matchId }),
  ]);
  const proofsBy = new Map<string, string[]>();
  for (const r of (proofRows ?? []) as { player_id: string; payment_id: string }[]) proofsBy.set(r.player_id, [...(proofsBy.get(r.player_id) ?? []), r.payment_id]);
  const match = m as (MatchLite & { short_id?: string | null }) | null;
  if (!match) return null;
  const expenses = ((exps ?? []) as MatchExpense[]).map((e) => ({ ...e, amount_paise: Number(e.amount_paise) }));
  const ids = expenses.map((e) => e.id);
  const finalized = match.status === "finalized";
  const [team, players, { data: shareRows }, { data: adj }, { data: progress }, { data: paid }, { data: unpaidRows }, { data: admin }, isAdminAccount, payBacks] = await Promise.all([
    teamRow(match.team_id, db),
    roster(match.team_id, db),
    ids.length
      ? db.read("expense_shares", () => supabase.from("expense_shares").select("expense_id, player_id, amount_paise, adjustment, fixed_paise, adjustment_reason").in("expense_id", ids))
      : Promise.resolve({ data: [] }),
    finalized ? db.rpc("match_adjustment_list", { p_match: matchId }) : Promise.resolve({ data: [] }),
    finalized ? db.rpc("team_match_progress", { p_team: match.team_id }) : Promise.resolve({ data: [] }),
    finalized ? db.rpc("match_pay_details", { p_match: matchId }) : Promise.resolve({ data: [] }),
    // Captain/treasurer only (the database refuses anyone else; then it's simply empty).
    finalized ? db.rpc("match_unpaid", { p_match: matchId }) : Promise.resolve({ data: [] }),
    finalized ? db.rpc("is_admin") : Promise.resolve({ data: false }),
    finalized ? adminAccount(db) : Promise.resolve(false),
    // Who paid more upfront than his share, and how he was paid back (APP-ROUND 41).
    finalized ? db.rpc("match_paybacks", { p_match: matchId }).then(({ data }) => toPayBacks(data)) : Promise.resolve(toPayBacks(null)),
  ]);
  if (!team) return null;
  const manager = roleOf(team, myId) !== "player";
  // Match log (4p, W4 item 3): captain, treasurer and admin only; the database checks it too.
  const log = manager || isAdminAccount === true
    ? (((await db.rpc("match_log", { p_match: matchId })).data ?? []) as MatchLogLine[])
    : [];
  const shares = ((shareRows ?? []) as MatchShare[]).map((s) => ({
    ...s, amount_paise: Number(s.amount_paise), fixed_paise: s.fixed_paise == null ? null : Number(s.fixed_paise),
  }));
  return {
    match, team, myId, manager, captain: roleOf(team, myId) === "captain", roster: players,
    participants: (parts ?? []) as MatchParticipant[], expenses, shares,
    admin: Boolean(admin),
    adminAccount: isAdminAccount === true,
    adjustments: ((adj ?? []) as MatchAdjustment[]).map((a) => ({
      ...a, amount_paise: Number(a.amount_paise), my_part: a.my_part == null ? null : Number(a.my_part),
      shares: a.shares?.map((x) => ({ ...x, amount_paise: Number(x.amount_paise) })) ?? null, questions: a.questions ?? [],
    })),
    myLeft: (toProgressMap(progress) as Map<string, MatchProgress>).get(matchId)?.my_left_paise ?? null,
    // What's left is all In Review (4ab): the pinned button rests as "In Review".
    myInReview: (toProgressMap(progress) as Map<string, MatchProgress>).get(matchId)?.my_in_review === true,
    // Team-wide progress, for the Archived / Match Locked label.
    progress: (toProgressMap(progress) as Map<string, MatchProgress>).get(matchId),
    // Who paid, when (and how / In Review since, for the captain, treasurer and admin).
    payDetails: ((paid ?? []) as PayDetail[]).map((r) => ({ ...r, amt: Number(r.amt), paid: Number(r.paid) })),
    unpaid: ((manager ? unpaidRows ?? [] : []) as { full_name: string; left_paise: number; in_review: boolean }[])
      .filter((u) => !u.in_review).map((u) => ({ name: u.full_name, leftPaise: Number(u.left_paise) })),
    proofsBy,
    log,
    payBacks,
  };
}
export interface MatchLogLine { at: string; who: string; what: string; tone: "green" | "gold" | "red" | "neutral" }
export type MatchData = NonNullable<Awaited<ReturnType<typeof loadMatch>>>;

// Pay and Payments (slice 4)

const PAY_COLS = "id, team_id, player_id, amount_paise, direction, method, write_off_kind, pay_app, utr, pay_ref, note, status, paid_at, rejected_reason, rejected_at, claimed_by_player, not_received, reject_kind, proof_added_at, proof_changes, proof_deleted_at";
const toPayments = (rows: unknown) => ((rows ?? []) as PaymentRow[]).map((p) => ({ ...p, amount_paise: Number(p.amount_paise) }));

/** A real UPI ID, only when the database agrees it's needed to pay (collector, or paying a player back). */
async function upiFor(teamId: string, playerId: string) {
  const { data } = await supabase.rpc("upi_for_payment", { p_team: teamId, p_player: playerId });
  return (data as string | null) ?? null;
}

/** The Payments tab (src/app/payments/page.tsx). */
/** Which match(es) each of my payments paid for ("Your payments"; W1 item 4), by payment id. */
async function myPaymentMatches(teamId?: string): Promise<Map<string, PaidFor[]>> {
  const { data } = await supabase.rpc("my_payment_matches", teamId ? { p_team: teamId } : {});
  return new Map(((data ?? []) as { payment_id: string; matches: PaidFor[] }[]).map((r) => [r.payment_id, r.matches]));
}

export interface WaiverRow {
  match_id: string; team_id: string; team_name: string; match_date: string; title: string; at: string;
  kind: "waived" | "reduced"; saved_paise: number; reason: string | null;
}

async function loadPaymentsTabRaw() {
  const myId = await me();
  const teamsP = myTeams(myId);
  const [teams, { data: dues }, { data: pays }, { data: claimed }, paidFor, { data: waiverRows }] = await Promise.all([
    teamsP, supabase.rpc("player_dues"),
    // My own; not picked out of the whole team's newest 60, where a busy captain's own could drop off (28 Dec 2026).
    supabase.from("payments").select(PAY_COLS).eq("player_id", myId ?? "00000000-0000-0000-0000-000000000000").order("paid_at", { ascending: false }).limit(15),
    teamsP.then((ts) => onlyTeams(supabase.from("payments").select("team_id"), ts.filter((t) => t.role !== "player").map((t) => t.id)).eq("status", "claimed")),
    myPaymentMatches(),
    // Waived and reduced fees among "Your payments" (4p, W3 item 6): no money moved, just what it was.
    supabase.rpc("my_waivers"),
  ]);
  const collects = new Set(teams.filter((t) => collectorOf(t) === myId).map((t) => t.id));
  const { owing, owe } = leftToPay(((dues ?? []) as { team_id: string; team_name: string; net_paise: number; pending_claims_paise: number }[]), collects);
  const managed = teams.filter((t) => t.role !== "player");
  const managedIds = new Set(managed.map((t) => t.id));
  const toConfirm = new Map<string, number>();
  for (const p of (claimed ?? []) as { team_id: string }[]) if (managedIds.has(p.team_id)) toConfirm.set(p.team_id, (toConfirm.get(p.team_id) ?? 0) + 1);
  const waivers = ((waiverRows ?? []) as WaiverRow[]).slice(0, 15).map((w) => ({ ...w, saved_paise: Number(w.saved_paise) }));
  // Which match(es) each team's dues are for (owner, 23 Dec 2026), and whose team it is when two share a name.
  const [openMatches, sameName] = await Promise.all([
    Promise.all(owing.map(async (r) => [r.team_id, ((((await supabase.rpc("my_open_matches", { p_team: r.team_id })).data ?? []) as OpenMatch[])
      .map((m) => ({ ...m, left_paise: Number(m.left_paise) })))] as const)).then((x) => new Map(x)),
    sameNamesOf(teams, myId),
  ]);
  return { myId, teams, managed, owing, owe, toConfirm, paidFor, waivers, mine: toPayments(pays), openMatches, sameName };
}

/** Pay your dues (src/app/teams/[id]/pay/page.tsx). */
async function loadPayRaw(teamId: string) {
  // One round on mobile data, not three: what needs the team or my dues starts the moment those arrive.
  const teamP = teamRow(teamId);
  const meP = me();
  const duesP = supabase.rpc("player_dues");
  const collectorP = teamP.then((t) => (t ? collectorOf(t) : null));
  const othersP = Promise.all([collectorP, meP]).then(([col, id]) => (col && col !== id ? col : null));
  const posP = Promise.all([teamP, meP, duesP]).then(([t, id, { data: dues }]) => {
    const row = ((dues ?? []) as { team_id: string; balance_paise: number; pending_claims_paise: number; held_paise: number; net_paise: number }[])
      .find((d) => d.team_id === teamId);
    return payPosition({
      balance: Number(row?.balance_paise ?? 0), pending: Number(row?.pending_claims_paise ?? 0), held: Number(row?.held_paise ?? 0), net: Number(row?.net_paise ?? 0),
    }, !!t && collectorOf(t) === id);
  });
  const owedP = Promise.all([posP, collectorP, meP]).then(async ([p, col, id]) => {
    if (p.passOn <= 0) return [] as OwedPlayer[];
    const { data } = await supabase.rpc("players_owed", { p_team: teamId });
    return ((data ?? []) as OwedPlayer[]).map((o) => ({ ...o, owed_paise: Number(o.owed_paise) }))
      .filter((o) => o.player_id !== id && o.player_id !== col);
  });
  const owedUpiP = owedP.then(async (owed) => Object.fromEntries(await Promise.all(owed.map(async (o) => [o.player_id, await upiFor(teamId, o.player_id)] as const))));
  const [team, myId, players, { data: pays }, paidFor, pos, owed, owedUpi, payeeUpi, changed, ref, open] = await Promise.all([
    teamP, meP, roster(teamId),
    supabase.from("payments").select(PAY_COLS).eq("team_id", teamId).order("paid_at", { ascending: false }).limit(20),
    myPaymentMatches(teamId), posP, owedP, owedUpiP,
    collectorP.then((col) => (col ? upiFor(teamId, col) : null)),
    othersP.then(async (col) => (col ? (await supabase.rpc("upi_recently_changed", { p_team: teamId, p_player: col })).data as unknown : null)),
    // This player's reference for this team ("CS-7K2Q9A") and the matches he still owes for, for the UPI note.
    othersP.then(async (col) => (col ? (await supabase.rpc("my_pay_ref", { p_team: teamId })).data as unknown : null)),
    othersP.then(async (col) => (col ? (await supabase.rpc("my_open_matches", { p_team: teamId })).data as unknown : [])),
  ]);
  if (!team || !myId) return null;
  const collector = collectorOf(team);
  const iCollect = collector === myId;
  const payRef = typeof ref === "string" && /^CS-[0-9A-F]{6}$/.test(ref) ? ref : null;
  const openMatches = (Array.isArray(open) ? (open as OpenMatch[]) : []).map((m) => ({ ...m, left_paise: Number(m.left_paise) }));
  const payeeRow = players.find((r) => r.player_id === collector);
  return {
    team, myId, iCollect, pos, owed, owedUpi, payRef, openMatches, paidFor,
    // His own name, for the payment note.
    myName: players.find((r) => r.player_id === myId)?.full_name ?? null,
    payee: {
      id: collector, name: payeeRow?.full_name ?? "the treasurer", avatar: payeeRow?.avatar_url ?? null, upiMasked: payeeRow?.upi_id ?? null,
      upiForLink: payeeUpi, role: team.treasurer_id ? "Treasurer" : "Captain", upiChangedAt: typeof changed === "string" ? changed : null,
    },
    mine: toPayments(pays).filter((p) => p.player_id === myId),
  };
}
export type PayData = NonNullable<Awaited<ReturnType<typeof loadPay>>>;

export interface OwedPlayer { player_id: string; full_name: string; avatar_url: string | null; owed_paise: number; for_text?: string | null }

/** What the team owes each player, per match (team_owed_back_by_match; 11 Dec 2026). Captain/treasurer only. */
async function owedBackByMatch(teamId: string, db: Asker = oneByOne): Promise<OwedBack[]> {
  const { data } = await db.rpc("team_owed_back_by_match", { p_team: teamId });
  return ((data ?? []) as OwedBack[]).map((o) => ({ ...o, owed_paise: Number(o.owed_paise) }));
}

/** A team's Payments (src/app/teams/[id]/payments/page.tsx): captain, treasurer, or the admin (reverse / undo only). */
async function loadTeamPaymentsRaw(teamId: string) {
  const db = await oneTrip("payments", teamId);
  // Everything is asked for at once (the database only answers the captain, treasurer or admin);
  // the pay-back UPI IDs follow as soon as the team and its dues arrive.
  const teamP = teamRow(teamId, db);
  const meP = me(db);
  const duesP = teamDues(teamId, db);
  const payBackP = Promise.all([teamP, meP, duesP]).then(async ([t, id, dues]) => {
    const col = t ? collectorOf(t) : null;
    if (!col || col !== id) return {} as Record<string, string | null>;
    const owed = teamPaymentsView(dues, col).owed;
    return Object.fromEntries(await Promise.all(owed.map(async (d) => [d.player_id, await upiFor(teamId, d.player_id)] as const)));
  });
  const [team, myId, { data: unlocked }, players, { data: pays }, dues, { data: nr }, { data: ru }, disputeRows, payBackUpi, openDuesRaw, owedBack, paidForRaw, access, { data: tb }] = await Promise.all([
    teamP, meP, db.rpc("is_admin"),
    roster(teamId, db),
    db.read("payments", () => supabase.from("payments").select(PAY_COLS).eq("team_id", teamId).order("paid_at", { ascending: false }).limit(80)),
    duesP,
    db.read("not_received", () => supabase.from("payments").select("player_id").eq("team_id", teamId).eq("not_received", true)),
    db.rpc("team_reverse_until", { p_team: teamId }),
    // The team's money disputes (security round 3b): the captain and treasurer see them; CricSplit decides.
    Promise.all([teamP, meP]).then(async ([t, id]) => {
      if (!t || roleOf(t, id) === "player") return { rows: [] as unknown, matches: [] as ReportMatches[] };
      const [{ data: rows }, { data: matches }] = await Promise.all([
        db.rpc("team_disputes", { p_team: teamId }), db.rpc("report_matches", { p_team: teamId })]);
      return { rows: rows as unknown, matches: (matches ?? []) as ReportMatches[] };
    }),
    payBackP,
    // "For which match?" (T3): what each player still owes per match (captain/treasurer only).
    Promise.all([teamP, meP]).then(async ([t, id]) => (t && roleOf(t, id) !== "player"
      ? ((await db.rpc("team_open_dues", { p_team: teamId })).data ?? []) as OpenDue[] : [] as OpenDue[])),
    // Which match each pay-back is for (W14).
    Promise.all([teamP, meP]).then(([t, id]) => (t && roleOf(t, id) !== "player" ? owedBackByMatch(teamId, db) : [] as OwedBack[])),
    // The match each payment in History was for (4y).
    db.rpc("team_payment_matches", { p_team: teamId }).then(({ data }) => data),
    // "Captains can reverse payments" (4y): off by default; the admin always can. The database enforces it.
    loadAccessRaw(db),
    // How many payments each player took back in 30 days (4ad; captain/treasurer/admin, database-checked).
    db.rpc("team_taken_back_counts", { p_team: teamId }),
  ]);
  const takenBack = new Map(((tb ?? []) as { player_id: string; taken_back: number }[]).map((r) => [r.player_id, Number(r.taken_back)]));
  if (!team) return null;
  const paidFor = new Map(((paidForRaw ?? []) as { payment_id: string; matches: { opponent: string | null; match_date: string }[] }[])
    .map((r) => [r.payment_id, r.matches]));
  const manager = roleOf(team, myId) !== "player";
  const admin = !manager && unlocked === true;
  if (!manager && !admin) return { team, allowed: false as const };
  // When Reverse freezes for each approved payment (3 weeks after the match, or 7 days after approval).
  const reverseUntil = new Map(((ru ?? []) as { payment_id: string; reverse_until: string | null }[])
    .filter((r) => r.reverse_until).map((r) => [r.payment_id, r.reverse_until as string]));
  const collector = collectorOf(team);
  const view = teamPaymentsView(dues, collector);
  const notReceived = new Map<string, number>();
  for (const r of (nr ?? []) as { player_id: string }[]) notReceived.set(r.player_id, (notReceived.get(r.player_id) ?? 0) + 1);
  const payments = toPayments(pays);
  // Thumbnails next to Approve (section T): 5-minute links for payments In Review with a screenshot.
  // And whether one of them may have been used already (2 Jan 2027).
  const toCheck = payments.filter((p) => p.status === "claimed");
  const [proofThumbs, doubts] = await Promise.all([
    manager ? proofLinks(toCheck.filter((p) => proofStatus(p) === "kept").map((p) => p.id)).catch(() => new Map<string, string>()) : new Map<string, string>(),
    manager && toCheck.some((p) => p.method === "upi" && p.direction === "in")
      ? supabase.rpc("review_doubts", { p_team: teamId }).then(({ data }) => (data ?? []) as (Doubt & { payment_id: string })[], () => [])
      : [],
  ]);
  return { team, allowed: true as const, adminOnly: !manager, admin: unlocked === true, reverseUntil, myId, collector, roster: players, payments, ...view, notReceived, takenBack, payBackUpi,
    disputes: (disputeRows.rows ?? []) as TeamDispute[], disputeMatches: new Map(disputeRows.matches.map((m) => [m.report_id, m])), proofThumbs, doubts,
    openDues: openDuesRaw.map((d) => ({ ...d, amt: Number(d.amt), left_paise: Number(d.left_paise), review_paise: Number(d.review_paise) })),
    owedBack, paidFor, reverseOpen: access.reverseOpen, advanceOpen: access.advanceOpen };
}
export type TeamPaymentsData = Extract<NonNullable<Awaited<ReturnType<typeof loadTeamPayments>>>, { allowed: true }>;


// Your account (slice 6)

export interface NumberChangeState {
  email: { state: "none" | "unverified" | "verified"; email: string | null; trusted_from: string | null };
  deletion_pending: boolean;
  next_allowed: string | null;
  request: { target: string; confirmed: boolean; code_until: string | null; link_until: string } | null;
}

/** Change your number (src/app/profile/number/page.tsx). */
async function loadNumberChangeRaw() {
  const [{ data: user }, { data, error }] = await Promise.all([supabase.auth.getUser(), supabase.rpc("my_number_change")]);
  if (!user.user || error) return null;
  return { phone: user.user.phone || null, state: data as NumberChangeState };
}

export interface DeletionCheck {
  login_phone: string | null;
  requested_at: string | null;
  confirmed_until: string | null;
  captain_of: { team_id: string; name: string }[];
  teams: { team_id: string; name: string; balance: number; held: number; net: number }[];
}

/** Delete your account (src/app/profile/delete/page.tsx). */
async function loadDeletionCheckRaw(): Promise<DeletionCheck | null> {
  const { data } = await supabase.rpc("my_deletion_check");
  if (!data) return null;
  const d = data as DeletionCheck;
  return { ...d, teams: d.teams.map((t) => ({ ...t, balance: Number(t.balance), held: Number(t.held), net: Number(t.net) })) };
}

// Admin (slice 7). The same reads as the website's /admin pages (shared/admin.ts); the database checks is_admin each time.

export interface AdminCheck { admin: boolean; fresh_until?: string | null; login_phone?: string | null; email_ok?: boolean; email?: string | null }
async function loadAdminCheckRaw(): Promise<AdminCheck> {
  const { data } = await supabase.rpc("admin_check");
  return (data ?? { admin: false }) as AdminCheck;
}

export interface AppVersionRow { platform: "android" | "ios"; min_supported_version: string; latest_version: string; update_message: string | null; update_url: string | null }

async function loadAdminOverviewRaw() {
  const [o, attention, access, { data: speed }, { data: weeks }, { data: versions }, { data: asking }, { data: reports }, { data: logins }, { data: announcements }, { data: totals }] = await Promise.all([
    getAdminOverview(supabase), getAdminAttention(supabase), loadAccess(), supabase.rpc("admin_nav_timings"),
    supabase.rpc("admin_weekly_money", { p_weeks: 12 }),
    supabase.from("app_config").select("platform, min_supported_version, latest_version, update_message, update_url"),
    // As the website's Admin (Under Lights): team requests on their own, and the counts for the tiles and Run the App.
    supabase.rpc("admin_team_requests", { p_filter: "open" }), supabase.rpc("admin_reports", { p_filter: "open" }),
    supabase.rpc("admin_contact_changes"), supabase.rpc("admin_announcements"), supabase.rpc("admin_message_totals", { p_days: 30 }),
  ]);
  const requests = ((asking ?? []) as { id: string; team_name: string; full_name: string; city: string; asked_at: string }[]).map((r) => (
    { kind: "team_request" as const, title: `Wants to start ${r.team_name}`, detail: `${r.full_name}, ${r.city}`, team_id: null, ref_id: r.id, since: r.asked_at }));
  const count = (rows: unknown) => (Array.isArray(rows) ? rows.length : 0);
  return {
    o, attention: [...requests, ...attention] as AdminAttention[], access,
    counts: { reports: count(reports), requests: requests.length, logins: count(logins),
      sent: Number(((totals ?? []) as { sent: number }[])[0]?.sent ?? 0),
      showing: ((announcements ?? []) as { title: string; showing: boolean }[]).find((a) => a.showing)?.title ?? null },
    speed: (speed ?? []) as { route: string; taps: number; typical_ms: number; slow_ms: number }[],
    weeks: ((weeks ?? []) as { week: string; collected_paise: number; dues_paise: number }[])
      .map((w) => ({ ...w, collected_paise: Number(w.collected_paise), dues_paise: Number(w.dues_paise) })),
    versions: (versions ?? []) as AppVersionRow[],
  };
}

export interface FoundPlayer {
  player_id: string; full_name: string; phone: string | null; verified: boolean;
  login: "phone" | "google" | "none"; avatar_url: string | null; teams: string | null; deleted: boolean;
}
export interface DupRow { group_name: string; player_id: string; full_name: string; phone: string | null; login: "phone" | "google" | "none"; teams: string | null }

/** Security round 3a: anyone with a warning, hold or ban on record (12 months), or a flag (admin_standings). */
export interface StandingRow {
  player_id: string; full_name: string; avatar_url: string | null; state: "ok" | "held" | "banned"; until: string | null;
  warnings: number; flags: string[] | null; last_kind: string | null; last_reason: string | null; last_at: string | null;
}
export interface StandingEvent { kind: "warning" | "hold" | "ban" | "hold_lifted" | "ban_lifted"; reason: string; until: string | null; created_at: string; by_name: string | null }

async function loadAdminPlayersRaw(o: { q: string; filter: string; grade?: string; page: number; sort?: PlayerSort }) {
  const dupMode = o.filter === "duplicates";
  const standingMode = o.filter === "standing";
  const [list, dup, { data: blocked }, { data: standing }] = await Promise.all([
    dupMode || standingMode ? Promise.resolve({ rows: [] as AdminPlayer[], total: 0 })
      : getAdminPlayers(supabase, { q: o.q, filter: o.filter, grade: o.grade, page: o.page, perPage: PER_PAGE, sort: o.sort }),
    dupMode ? supabase.rpc("admin_possible_duplicates") : Promise.resolve({ data: [] }),
    supabase.rpc("admin_blocked_from_teams"),
    supabase.rpc("admin_standings"),
  ]);
  const standings = ((standing ?? []) as StandingRow[]).map((s) => ({ ...s, warnings: Number(s.warnings ?? 0) }));
  return { ...list, dups: (dup.data ?? []) as DupRow[], blocked: new Set(((blocked ?? []) as string[]).map(String)), standings };
}

/** One player's warnings, holds and bans (kept 12 months), newest first. */
async function loadAdminStandingRaw(playerId: string): Promise<StandingEvent[]> {
  const { data } = await supabase.rpc("admin_player_standing", { p_player: playerId });
  return (data ?? []) as StandingEvent[];
}

export async function findAdminPlayer(id: string): Promise<FoundPlayer | null> {
  const { data } = await supabase.rpc("admin_find_players", { p_query: id });
  return ((data ?? []) as FoundPlayer[]).find((p) => p.player_id === id) ?? null;
}

export const loadAdminTeams = (o: { filter: string; q: string }) => getAdminTeams(supabase, o);
export const loadAdminRoster = (teamId: string) => roster(teamId);
export const loadAdminMatches = (o: { status: string; team?: string; q: string; page: number }) => getAdminMatches(supabase, { ...o, perPage: PER_PAGE });

async function loadAdminActivityRaw(o: { team?: string; page: number }) {
  const { rows, total } = await getAdminActivity(supabase, { ...o, perPage: PER_PAGE });
  return { total, items: dedupeActivity(rows).map((r) => ({ id: r.id, at: r.created_at, who: r.actor_name, teamId: r.team_id, teamName: r.team_name, ...describeActivity(r) })) };
}

export interface AdminMessage {
  id: number; created_at: string; template: string; player_name: string; team_name: string | null; stage: number | null;
  amount_paise: number | null; status: "sent" | "failed" | "skipped"; detail: string | null; total: number;
  /** WhatsApp's ticks (section Q): when Meta said it was delivered / read. */
  delivered_at?: string | null; read_at?: string | null;
}
export interface MessageTotals { sent: number; delivered: number; read: number; failed: number }
async function loadAdminMessagesRaw(page: number) {
  const [{ data }, { data: totalsData }] = await Promise.all([
    supabase.rpc("admin_messages", { p_limit: PER_PAGE, p_offset: (page - 1) * PER_PAGE }),
    supabase.rpc("admin_message_totals", { p_days: 30 }),
  ]);
  const rows = (data ?? []) as AdminMessage[];
  const t = ((totalsData ?? []) as MessageTotals[])[0];
  const totals: MessageTotals | null = t ? { sent: Number(t.sent), delivered: Number(t.delivered), read: Number(t.read), failed: Number(t.failed) } : null;
  return { rows, total: Number(rows[0]?.total ?? 0), totals };
}

export interface ContactChange {
  id: number; changed_at: string; player_id: string | null; player_name: string; kind: "phone" | "email";
  old_masked: string | null; new_masked: string | null; undone_at: string | null; can_undo: boolean;
}
async function loadAdminLoginsRaw() {
  const { data } = await supabase.rpc("admin_contact_changes");
  return (data ?? []) as ContactChange[];
}

export interface AdminAnnouncement {
  id: string; title: string; body: string; place: "both" | "landing" | "home"; ends_at: string | null; created_at: string; ended_at: string | null; showing: boolean;
}
async function loadAdminAnnouncementsRaw() {
  const { data } = await supabase.rpc("admin_announcements");
  return (data ?? []) as AdminAnnouncement[];
}

// Every screen loader fails with "You're offline" when a request didn't get through, instead of showing gaps (4o).
export const loadAccess = offlineSafe(() => loadAccessRaw());
export const loadHome = offlineSafe(loadHomeRaw);
export const loadTeams = offlineSafe(loadTeamsRaw);
export const loadTeam = offlineSafe(loadTeamRaw);
export const loadSquad = offlineSafe(loadSquadRaw);
export const loadEmailVerify = offlineSafe(loadEmailVerifyRaw);
export const loadProfile = offlineSafe(loadProfileRaw);
export const loadBell = offlineSafe(loadBellRaw);
export const loadPlayerCard = offlineSafe(loadPlayerCardRaw);
export const loadActivity = offlineSafe(loadActivityRaw);
export const loadNotifications = offlineSafe(loadNotificationsRaw);
export const loadManagesTeam = offlineSafe(loadManagesTeamRaw);
export const loadNewMatchChooser = offlineSafe(loadNewMatchChooserRaw);
export const loadNewMatch = offlineSafe(loadNewMatchRaw);
export const loadMatch = offlineSafe(loadMatchRaw);
export const loadPaymentsTab = offlineSafe(loadPaymentsTabRaw);
export const loadPay = offlineSafe(loadPayRaw);
export const loadTeamPayments = offlineSafe(loadTeamPaymentsRaw);
export const loadNumberChange = offlineSafe(loadNumberChangeRaw);
export const loadDeletionCheck = offlineSafe(loadDeletionCheckRaw);
export const loadAdminCheck = offlineSafe(loadAdminCheckRaw);
export const loadAdminOverview = offlineSafe(loadAdminOverviewRaw);
export const loadAdminPlayers = offlineSafe(loadAdminPlayersRaw);
export const loadAdminStanding = offlineSafe(loadAdminStandingRaw);
export const loadAdminActivity = offlineSafe(loadAdminActivityRaw);
export const loadAdminMessages = offlineSafe(loadAdminMessagesRaw);
export const loadAdminLogins = offlineSafe(loadAdminLoginsRaw);
export const loadAdminAnnouncements = offlineSafe(loadAdminAnnouncementsRaw);

/** Profile → Notifications: the push groups I switched off (0.6.0). */
export async function loadPushOff() {
  const { data, error } = await supabase.rpc("my_push_off");
  if (error) throw error;
  return (data ?? []) as string[];
}
