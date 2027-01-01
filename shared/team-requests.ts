/**
 * Asking to start a team (20 Dec 2026, W30). The database decides (20261220180000_team_start_requests.sql);
 * these are the words and choices.
 */

export type TeamStartState = "none" | "pending" | "waitlisted" | "approved" | "declined";

/** my_team_start(): where my latest request stands, and why I can't send one now (null: I can). */
export interface TeamStart {
  state: TeamStartState;
  problem: string | null;
  team_name?: string;
  reason?: string | null;
  asked_at?: string;
}

export const TEAM_REQUEST_LIMITS = { city: 40, minPlayers: 2, note: 120 } as const;

/** The limit is set in Admin (default_team_max()), so it's always passed in. */
export const playersLimitText = (max: number) => `A team can have up to ${max} players for now. Need more? Email hello@cricsplit.com`;

export const HEARD: { value: string; label: string }[] = [
  { value: "friend", label: "A friend or teammate" },
  { value: "captain", label: "Another team's captain" },
  { value: "whatsapp", label: "A WhatsApp group" },
  { value: "search", label: "Google or another search" },
  { value: "social", label: "Instagram, YouTube or other social media" },
  { value: "other", label: "Somewhere else" },
];
export const heardLabel = (v: string) => HEARD.find((h) => h.value === v)?.label ?? v;

/** The ready-made reasons for a decline: exactly what the player reads (same words as team_decline_text()). */
export const DECLINE_REASONS: { value: string; text: string }[] = [
  { value: "exists", text: "Your team is already on CricSplit. Ask your captain to add you." },
  { value: "details", text: "We couldn't confirm your team's details." },
  { value: "test", text: "This looks like a duplicate or test request." },
];

/** One request as the database hands it to the admin's message (team_request_line()). Never the number or the email. */
export interface AdminRequestLine { id: string; who: string; team: string; city: string; players: number; heard: string; asked: string }

/** The admin's message as stored: one request, or the list of those still waiting (n: how many in all). Null if it can't be read. */
export function adminRequests(detail: string | null | undefined): { n: number; list: AdminRequestLine[] } | null {
  try {
    const d = JSON.parse(detail ?? "") as Partial<AdminRequestLine> & { n?: number; list?: AdminRequestLine[] };
    if (Array.isArray(d.list) && d.list.length > 0) return { n: Math.max(Number(d.n) || 0, d.list.length), list: d.list };
    return d.id && d.team ? { n: 1, list: [d as AdminRequestLine] } : null;
  } catch {
    return null;
  }
}

/** A message's detail: the team's name, then (declined only) the reason on a second line. */
export function teamRequestDetail(detail: string | null | undefined) {
  const [team = "", ...rest] = (detail ?? "").split("\n");
  return { team: team.trim() || "your team", reason: rest.join(" ").trim() || "Not given" };
}
