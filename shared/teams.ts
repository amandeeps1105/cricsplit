/**
 * Teams and money positions, the same on the website and in the app. The amounts
 * come from the database (player_dues, team_dues); these only decide how to show
 * them, e.g. that a positive balance for the person who collects a team's money is
 * team money in hand, not a debt.
 */

export type Role = "captain" | "treasurer" | "player";

export interface TeamRef {
  id: string;
  captain_id: string;
  treasurer_id: string | null;
}

export function roleOf(team: TeamRef, playerId: string | null): Role {
  if (!playerId) return "player";
  if (team.captain_id === playerId) return "captain";
  if (team.treasurer_id === playerId) return "treasurer";
  return "player";
}

export function canManage(team: TeamRef, playerId: string | null) {
  return roleOf(team, playerId) !== "player";
}

/** Who collects the team's money: the treasurer, or the captain if there's no treasurer. */
export function collectorOf(team: TeamRef) {
  return team.treasurer_id ?? team.captain_id;
}

export const ROLE_LABEL: Record<Role, string> = { captain: "Captain", treasurer: "Treasurer", player: "Player" };

/** One row of player_dues (my position in one team), amounts as numbers. */
export interface MyDues {
  team_id: string;
  team_name: string;
  member_status: "active" | "removed";
  owed_paise: number;
  paid_in_paise: number;
  net_paise: number;
  pending_claims_paise: number;
}

/** player_dues comes back with numbers as strings in places; make them numbers. */
export function toMyDues(rows: unknown): MyDues[] {
  return ((rows ?? []) as MyDues[]).map((r) => ({
    ...r,
    owed_paise: Number(r.owed_paise ?? 0),
    paid_in_paise: Number(r.paid_in_paise ?? 0),
    net_paise: Number(r.net_paise ?? 0),
    pending_claims_paise: Number(r.pending_claims_paise ?? 0),
  }));
}

export interface HomeRow extends MyDues {
  role: Role;
  /** I collect this team's money. */
  collects: boolean;
  /** What I owe (0 for the collector). */
  owe: number;
  /** What the team owes me. */
  owedToMe: number;
  /** Team money I hold (collector only). */
  holding: number;
  pending: number;
}

/** Home's money card and team list (src/app/dashboard/page.tsx). */
export function homeSummary(dues: MyDues[], teams: (TeamRef & { closed_at: string | null })[], me: string | null) {
  const collects = new Set(teams.filter((t) => collectorOf(t) === me).map((t) => t.id));
  const rows: HomeRow[] = dues.map((t) => {
    const net = t.net_paise;
    const mine = collects.has(t.team_id);
    const team = teams.find((x) => x.id === t.team_id);
    return {
      ...t,
      role: team ? roleOf(team, me) : "player",
      collects: mine,
      owe: mine ? 0 : Math.max(0, net),
      owedToMe: Math.max(0, -net),
      holding: mine ? Math.max(0, net) : 0,
      pending: t.pending_claims_paise,
    };
  });
  const owe = rows.reduce((s, t) => s + t.owe, 0);
  const myInReview = rows.reduce((s, t) => s + (t.collects ? 0 : t.pending), 0);
  const owing = rows.filter((t) => t.owe > 0);
  const playerRows = rows.filter((t) => !t.collects);
  const owedAll = playerRows.reduce((s, t) => s + t.owed_paise, 0);
  // Settled = my share minus what's left to pay, so money paid upfront counts and money paid back to me doesn't (owner, 24 Dec 2026:
  // paid in alone said 97% to a player who owed nothing). Never 100% while anything is left.
  const settledAll = playerRows.reduce((s, t) => s + Math.max(0, t.owed_paise - t.owe), 0);
  const settledPct = settledAll < owedAll ? Math.floor((100 * settledAll) / owedAll) : 100;
  const holding = rows.reduce((s, t) => s + t.holding, 0);
  const owedToMe = rows.reduce((s, t) => s + t.owedToMe, 0);
  const closed = new Set(teams.filter((t) => t.closed_at).map((t) => t.id));
  // Closed teams are settled; they live under Teams > Closed teams.
  const active = rows.filter((t) => t.member_status === "active" && !closed.has(t.team_id));
  return { rows, owe, myInReview, owing, owedAll, settledAll, settledPct, holding, owedToMe, active };
}

export interface TeamMoney {
  owe: number;
  holding: number;
  owedToMe: number;
}

/** Per team on the Teams list: what you still have to pay (after In Review), or the team money you hold. */
export function teamsListMoney(dues: MyDues[], teams: TeamRef[], me: string | null) {
  const money = new Map<string, TeamMoney>();
  for (const d of dues) {
    const team = teams.find((t) => t.id === d.team_id);
    const collects = !!team && collectorOf(team) === me;
    money.set(d.team_id, {
      owe: collects ? 0 : Math.max(0, d.net_paise - d.pending_claims_paise),
      holding: collects ? Math.max(0, d.net_paise) : 0,
      owedToMe: Math.max(0, -d.net_paise),
    });
  }
  return money;
}

/** The team screen's card for me (src/app/teams/[id]/page.tsx). */
export function myTeamPosition(myRow: { net_paise: number; pending_claims_paise: number } | undefined, iCollect: boolean) {
  const net = Number(myRow?.net_paise ?? 0);
  const balance = iCollect ? Math.min(0, net) : net;
  const holding = iCollect ? Math.max(0, net) : 0;
  // What's left after payments In Review.
  const toPay = Math.max(0, balance - Number(myRow?.pending_claims_paise ?? 0));
  return { balance, holding, toPay };
}

/** One row of team_dues (captain/treasurer view), amounts as numbers. */
export interface DuesRow {
  player_id: string;
  full_name: string;
  member_status: "active" | "removed";
  verified: boolean;
  owed_paise: number;
  paid_in_paise: number;
  written_off_paise: number;
  pending_claims_paise: number;
  balance_paise: number;
  /** Team money held by the collector (treasurer, or captain if none). 0 for everyone else. */
  held_paise: number;
  /** balance + held: the person's real position. */
  net_paise: number;
}

export function toDuesRows(rows: unknown): DuesRow[] {
  return ((rows ?? []) as DuesRow[]).map((d) => ({
    ...d,
    owed_paise: Number(d.owed_paise),
    paid_in_paise: Number(d.paid_in_paise),
    written_off_paise: Number(d.written_off_paise),
    pending_claims_paise: Number(d.pending_claims_paise),
    balance_paise: Number(d.balance_paise),
    held_paise: Number(d.held_paise),
    net_paise: Number(d.net_paise),
  }));
}

/** The captain/treasurer's card on the team screen: still to collect, who owes, % collected, In Review. */
export function collectSummary(dues: DuesRow[], collector: string) {
  const others = dues.filter((d) => d.player_id !== collector);
  const toCollect = others.reduce((s, d) => s + Math.max(0, d.net_paise), 0);
  const owing = others.filter((d) => d.net_paise > 0);
  const owedEver = others.reduce((s, d) => s + Math.max(0, d.owed_paise), 0);
  // A brand-new team: nothing to collect yet, so "100% collected" would be wrong (owner, 28 Dec 2026).
  const anythingOwed = owedEver > 0;
  // Rounded down: 100% only when every rupee is in (owner, 30 Dec 2026: it said 100% with ₹2 to collect).
  const collectedPct = anythingOwed ? Math.max(0, Math.min(100, Math.floor((100 * (owedEver - toCollect)) / owedEver))) : 100;
  const inReviewPaise = others.reduce((s, d) => s + d.pending_claims_paise, 0);
  const pendingClaims = dues.filter((d) => d.pending_claims_paise > 0).length;
  return { toCollect, owing, collectedPct, anythingOwed, inReviewPaise, pendingClaims };
}

/** How a dues row reads (the line under the name on the Dues list). */
export function duesRowLabel(d: DuesRow, collector: string) {
  const isCollector = d.player_id === collector;
  const holder = d.held_paise > 0;
  const owes = !isCollector && !holder && d.net_paise > 0;
  const text = d.pending_claims_paise > 0
    ? { kind: "in_review" as const }
    : isCollector || holder
      ? d.net_paise > 0
        ? { kind: "text" as const, text: isCollector ? "Holding team money" : "Holding team money to hand over" }
        : { kind: "text" as const, text: "Team owes them; covered as players pay" }
      : d.member_status === "removed"
        ? { kind: "text" as const, text: "Former member" }
        : d.net_paise < 0
          ? { kind: "text" as const, text: "Team owes them" }
          : { kind: "text" as const, text: "Not paid yet" };
  return { isCollector, holder, owes, ...text };
}

/** Whether this person may start a team / add a match (the database checks again). */
export function creationAccess(settings: { key: string; on_value: boolean }[], admin: boolean, mayStart: boolean | null, oneTeamStops = false, approved = false) {
  const on = new Map(settings.map((r) => [r.key, r.on_value]));
  const teamsOpen = on.get("teams_open") ?? true;
  const matchesOpen = on.get("matches_open") ?? true;
  /** The admin has stopped this player starting teams. */
  const teamsBlocked = !admin && mayStart === false;
  /** He already runs an open team (20 Dec 2026, W29: one team per person). */
  const runsTeam = !admin && oneTeamStops;
  return {
    admin,
    teamsOpen,
    matchesOpen,
    signupsOpen: on.get("signups_open") ?? true,
    /** Captains and treasurers can see "Last seen" on their squad (section Q; off unless switched on). */
    lastSeenCaptains: on.get("last_seen_captains") ?? false,
    /** Players may pay more than they owe, kept as credit (11 Dec 2026; off unless switched on). */
    advanceOpen: on.get("advance_open") ?? false,
    /** Captains and treasurers can reverse approved payments (11 Dec 2026; off: Pro later). */
    reverseOpen: on.get("reverse_open") ?? false,
    /** Captains can ask who's playing (19 Dec 2026, W28; off unless switched on). */
    availabilityOpen: on.get("availability_open") ?? false,
    /** One person can be captain or treasurer of only one open team (W29; on unless switched off). */
    oneTeamOnly: on.get("one_team_only") ?? true,
    /** Captains can write dues off as "Give up" (W29; off unless switched on). */
    giveUpOpen: on.get("give_up_open") ?? false,
    teamsBlocked,
    runsTeam,
    /** New teams start by request (teams_open off), and the admin approved his (20 Dec 2026, W30): one team. */
    canCreateTeam: admin || ((teamsOpen || approved) && !teamsBlocked && !runsTeam),
    /** He can ask to start one instead: the Start a team buttons open the request form. */
    canAskForTeam: !admin && !teamsOpen && !approved && !teamsBlocked && !runsTeam,
    canCreateMatch: admin || matchesOpen,
  };
}

/** Blockers before a captain can close a team (team_lifecycle). */
export function closeBlockers(life: { drafts: number; in_review: number; unsettled: number }) {
  return [
    life.drafts > 0 && `${life.drafts} draft match${life.drafts === 1 ? "" : "es"} to finalize or delete`,
    life.in_review > 0 && `${life.in_review} payment${life.in_review === 1 ? "" : "s"} In Review`,
    life.unsettled > 0 && `${life.unsettled} player${life.unsettled === 1 ? "" : "s"} not settled (owing, owed, or holding team money)`,
  ].filter((b): b is string => !!b);
}

/** A to Z by name, ignoring case and accents. */
export function byName(a: string, b: string) {
  return a.localeCompare(b, "en-IN", { sensitivity: "base" });
}

/** What tells a team apart from another of yours with the same name (W31). */
export interface SameName {
  /** The captain's name, "you", or null when it couldn't be read. */
  captain: string | null;
  /** Only when the captain doesn't tell them apart either. */
  shortId: string | null;
  /** The line under the team's name: "Captain Rohit Sharma". */
  text: string;
}

type NamedTeam = TeamRef & { name: string; short_id?: string | null };

/** Same name, whatever the capitals, spaces and dots (as in Admin → Team requests). */
const nameKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The teams that share their name with another one in the list. */
export function teamsSharingAName<T extends { name: string }>(teams: T[]): T[] {
  const count = new Map<string, number>();
  for (const t of teams) count.set(nameKey(t.name), (count.get(nameKey(t.name)) ?? 0) + 1);
  return teams.filter((t) => nameKey(t.name) !== "" && (count.get(nameKey(t.name)) ?? 0) > 1);
}

/**
 * The line for each team that shares its name, by team id; teams with a name of their own aren't in it.
 * `captains`: captain's name by team id (not needed where it's me).
 */
export function sameNameLabels(teams: NamedTeam[], captains: Map<string, string>, me: string | null): Map<string, SameName> {
  const shared = teamsSharingAName(teams).map((t) => ({
    team: t, captain: t.captain_id === me ? "you" : captains.get(t.id) ?? null,
  }));
  return new Map(shared.map(({ team, captain }) => {
    const unclear = !captain || shared.some((o) => o.team.id !== team.id && nameKey(o.team.name) === nameKey(team.name)
      && o.captain?.toLowerCase() === captain.toLowerCase());
    const shortId = unclear ? team.short_id ?? null : null;
    const who = captain === "you" ? "Captain: you" : captain ? `Captain ${captain}` : null;
    return [team.id, { captain, shortId, text: [who, shortId].filter(Boolean).join(" | ") }];
  }));
}

/**
 * Still to be played, for Home's "Next Match" (owner, 24 Dec 2026): any match on a later day, and today's match until its
 * costs are shared (then it counts as played, and is the "Last Match").
 */
export function isScheduled(m: { match_date: string; status: string }, today: string) {
  return m.match_date > today || (m.match_date === today && m.status !== "finalized");
}

/** The day of the latest match already played, for "Last played 24 Dec" on a player's card (owner, 24 Dec 2026). */
export function lastPlayed(matches: { match_date: string; status: string }[], today: string) {
  return matches.filter((m) => !isScheduled(m, today)).reduce<string | null>((d, m) => (!d || m.match_date > d ? m.match_date : d), null);
}
