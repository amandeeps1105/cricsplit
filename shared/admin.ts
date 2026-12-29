import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Read-only admin data, used by the website's /admin pages and the app's Admin screens
 * (each passes its own Supabase client). Every function is checked again in the database (is_admin).
 */

export interface AdminOverview {
  players_registered: number; players_not_registered: number; players_deleted: number;
  new_players_7d: number; active_players_7d: number;
  teams_active: number; teams_closed: number;
  matches_draft: number; matches_finalized: number; matches_7d: number;
  costs_paise: number; collected_paise: number; outstanding_paise: number;
  in_review: number; in_review_paise: number; deletion_pending: number;
}

export interface AdminPlayer {
  player_id: string; full_name: string; avatar_url: string | null;
  status: "registered" | "not_registered" | "deletion_pending" | "deleted";
  phone: string | null; phone_verified: boolean; email: string | null; email_verified: boolean;
  teams: string | null; team_count: number; pay_grade: string | null; dues_count: number;
  owes_paise: number; joined_at: string;
  /** Last seen (section Q), or the last login before that. */
  last_active: string | null; total: number;
}

export interface AdminTeamRow {
  team_id: string; name: string; logo_url: string | null; created_at: string; closed_at: string | null;
  captain_id: string; captain_name: string; captain_can_login: boolean; treasurer_name: string | null;
  players: number; unregistered: number; matches: number; finalized: number; drafts: number;
  costs_paise: number; outstanding_paise: number; in_review: number; last_activity: string | null;
  /** The captain is on hold or banned (3a): the team needs a captain. */
  captain_standing?: "held" | "banned" | null;
  /** "T-7KQ3P" */
  short_id?: string | null;
}

export interface AdminMatch {
  match_id: string; team_id: string; team_name: string; opponent: string | null; venue: string | null;
  match_date: string; status: "draft" | "finalized"; created_at: string; finalized_at: string | null;
  total_paise: number; players: number; waived: number; costs: number; old_draft: boolean; total: number;
  /** "M-4H9X2C" */
  short_id?: string | null;
}

export interface AdminAttention {
  /** "team_request" comes from admin_team_requests, not admin_attention() (older apps don't know it). */
  kind: "review" | "captain" | "draft" | "deletion" | "question" | "report" | "team_request"; title: string; detail: string;
  team_id: string | null; ref_id: string; since: string;
}

export interface AdminActivity {
  id: number; created_at: string; actor_name: string; team_id: string | null; team_name: string | null;
  action: string; entity: string; entity_id: string | null; details: Record<string, unknown> | null; total: number;
}

const num = <T extends object>(row: T, keys: (keyof T)[]) => {
  const r = { ...row };
  for (const k of keys) (r as Record<keyof T, unknown>)[k] = Number(r[k] ?? 0);
  return r;
};

export async function getAdminOverview(supabase: SupabaseClient): Promise<AdminOverview | null> {
  const { data } = await supabase.rpc("admin_overview");
  if (!data) return null;
  return Object.fromEntries(Object.entries(data as Record<string, unknown>).map(([k, v]) => [k, Number(v ?? 0)])) as unknown as AdminOverview;
}

export async function getAdminPlayers(
  supabase: SupabaseClient, o: { q?: string; filter?: string; grade?: string; page: number; perPage: number; sort?: PlayerSort },
) {
  const { data } = await supabase.rpc("admin_players", {
    p_query: o.q ?? null, p_filter: o.filter ?? "all", p_grade: o.grade ?? null, p_limit: o.perPage, p_offset: (o.page - 1) * o.perPage,
    ...(o.sort && o.sort !== "recent" ? { p_sort: o.sort } : {}),
  });
  const rows = ((data ?? []) as AdminPlayer[]).map((r) => num(r, ["owes_paise", "total", "dues_count", "team_count"]));
  return { rows, total: rows[0]?.total ?? 0 };
}

export async function getAdminTeams(supabase: SupabaseClient, o: { filter?: string; q?: string }) {
  const { data } = await supabase.rpc("admin_team_list", { p_filter: o.filter ?? "active", p_query: o.q ?? null });
  return ((data ?? []) as AdminTeamRow[]).map((r) => num(r, ["costs_paise", "outstanding_paise"]));
}

export async function getAdminMatches(supabase: SupabaseClient, o: { status?: string; team?: string; q?: string; page: number; perPage: number }) {
  const { data } = await supabase.rpc("admin_matches", {
    p_status: o.status ?? "all", p_team: o.team ?? null, p_query: o.q ?? null, p_limit: o.perPage, p_offset: (o.page - 1) * o.perPage,
  });
  const rows = ((data ?? []) as AdminMatch[]).map((r) => num(r, ["total_paise", "total"]));
  return { rows, total: rows[0]?.total ?? 0 };
}

export async function getAdminAttention(supabase: SupabaseClient) {
  const { data } = await supabase.rpc("admin_attention");
  return (data ?? []) as AdminAttention[];
}

export async function getAdminActivity(supabase: SupabaseClient, o: { team?: string; page: number; perPage: number }) {
  const { data } = await supabase.rpc("admin_activity", { p_team: o.team ?? null, p_limit: o.perPage, p_offset: (o.page - 1) * o.perPage });
  const rows = ((data ?? []) as AdminActivity[]).map((r) => num(r, ["total"]));
  return { rows, total: rows[0]?.total ?? 0 };
}

/** "3 days ago", "just now"… for last-active and activity times. */
export function ago(iso: string | null, now = Date.now()) {
  if (!iso) return "Never";
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 90) return "Just now";
  const m = s / 60;
  if (m < 60) return `${Math.round(m)} min ago`;
  const h = m / 60;
  if (h < 24) return `${Math.round(h)} h ago`;
  const d = h / 24;
  if (d < 30) return `${Math.round(d)} day${Math.round(d) === 1 ? "" : "s"} ago`;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

/**
 * "Last seen 3 days ago", "Last seen just now", "Last seen 12 Nov 2026" (section Q). Before a player's first
 * visit is recorded it's his last login; null: "Not seen yet".
 */
export function lastSeenText(iso: string | null, now = Date.now()) {
  if (!iso) return "Not seen yet";
  const when = ago(iso, now);
  return `Last seen ${/ago$|^Just now$/.test(when) ? when.toLowerCase() : `on ${when}`}`;
}

/** How Admin → Players can be sorted. */
export const PLAYER_SORTS = [
  { value: "recent", label: "Last seen" },
  { value: "away", label: "Longest away" },
  { value: "name", label: "Name" },
] as const;
export type PlayerSort = (typeof PLAYER_SORTS)[number]["value"];

export const PER_PAGE = 30;

/** An admin fix is logged twice (the admin entry and the automatic one); show it once. */
export function dedupeActivity<T extends { action: string; actor_name: string; team_id: string | null; created_at: string }>(rows: T[]) {
  return rows.filter((r, i) => {
    const prev = rows[i - 1];
    return !(prev && prev.action.startsWith("admin_") && !r.action.startsWith("admin_") && prev.actor_name === r.actor_name
      && prev.team_id === r.team_id && Math.abs(Date.parse(prev.created_at) - Date.parse(r.created_at)) < 5000);
  });
}

/** Admin → Speed on your phone: names for the timed screens (website, then "App: …" from the phone app). */
export const SPEED_SCREENS: Record<string, string> = {
  "/dashboard": "Home", "/teams": "Teams", "/payments": "Payments", "/profile": "Profile",
  "/teams/[id]": "A team", "/teams/[id]/pay": "Pay", "/teams/[id]/players": "Team profile", "/teams/[id]/payments": "Team payments",
  "/matches/[id]": "A match", "/matches/[id]/split": "Every player's split", "/admin": "Admin", "/new": "New match (pick team)", "/teams/[id]/matches/new": "New match",
  "/open": "Opening the app (whole wait)", "/open/asked": "Opening the app (Home asked for)", "/open/visible": "Opening the app (Home visible)",
  "/open/server": "Opening the app (server's part)",
  "/teams/new": "New team", "/matches/[id]/expenses/new": "Add a cost", "/admin/players": "Admin players", "/admin/teams": "Admin teams",
  "/app/open": "App: opening (whole wait)", "/app/home": "App: Home", "/app/teams": "App: Teams", "/app/payments": "App: Payments",
  "/app/profile": "App: Profile", "/app/team/[id]": "App: a team", "/app/match/[id]": "App: a match", "/app/team/[id]/pay": "App: Pay",
  "/app/team/[id]/payments": "App: team payments", "/app/team/[id]/squad": "App: team profile", "/app/notifications": "App: notifications",
};
