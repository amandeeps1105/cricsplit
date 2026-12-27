/**
 * Reports and money disputes (security round, group 3b). The database decides
 * (`raise_report`, reasons checked there too); these are the words, the same on
 * the website and in the app.
 */

import { shortDate, shortDay } from "./format";

export type ReportTarget = "payment" | "match" | "player";
export type ReportStatus = "open" | "looking" | "resolved" | "dismissed" | "withdrawn";

/** The reasons offered for each kind of thing, in order. Money reasons make it a dispute. */
export const REPORT_REASONS: Record<ReportTarget, { value: string; label: string; dispute?: boolean }[]> = {
  payment: [
    { value: "paid_not_counted", label: "I paid, but it isn't counted", dispute: true },
    { value: "wrong_amount", label: "The amount is wrong", dispute: true },
    { value: "not_mine", label: "This payment isn't mine", dispute: true },
    { value: "other", label: "Something else" },
  ],
  match: [
    { value: "did_not_play", label: "I didn't play this match", dispute: true },
    { value: "wrong_share", label: "My share is wrong", dispute: true },
    { value: "wrong_details", label: "The match details are wrong" },
    { value: "other", label: "Something else" },
  ],
  player: [
    { value: "fake_player", label: "This isn't a real player" },
    { value: "impersonation", label: "They're pretending to be someone else" },
    { value: "abusive", label: "Abusive or threatening" },
    { value: "other", label: "Something else" },
  ],
};

export const REPORT_LIMITS = { perDay: 5, note: 200 } as const;

export function reasonLabel(target: ReportTarget, reason: string): string {
  return REPORT_REASONS[target]?.find((r) => r.value === reason)?.label ?? reason;
}

export const REPORT_STATUS: Record<ReportStatus, { label: string; tone: "neutral" | "gold" | "green" | "red" }> = {
  open: { label: "Sent", tone: "gold" },
  looking: { label: "Looking into it", tone: "gold" },
  resolved: { label: "Resolved", tone: "green" },
  dismissed: { label: "Closed", tone: "neutral" },
  withdrawn: { label: "Taken back", tone: "neutral" },
};

/** What the form says about the thing being reported. */
export const REPORT_INTRO: Record<ReportTarget, string> = {
  payment: "Tell CricSplit what's wrong with this payment. A money problem goes to CricSplit as a dispute; your captain and treasurer can see it. Nothing changes until it's looked at.",
  match: "Tell CricSplit what's wrong with this match. A money problem goes to CricSplit as a dispute; your captain and treasurer can see it. Nothing changes until it's looked at.",
  player: "Tell CricSplit what's wrong. Only CricSplit sees this report, not the player or your captain.",
};

export const REPORT_SENT = "Sent. CricSplit will look into it, and you'll get a notification with the outcome.";

/** The match(es) a report is about, and the day a payment was made (`report_matches` in the database, 27 Dec 2026). */
export interface ReportMatches {
  report_id: string; paid_at: string | null; team_name: string;
  matches: { id: string; opponent: string | null; match_date: string; venue: string | null }[];
}

/**
 * What a report is about, in plain words, from the database's label: "₹510.00, 24 Nov" (the captain's list), "₹510.00, Office XI"
 * (the player's own), "vs Rivals, 24 Nov", or a player's name. With `more`, the matches follow as rows to tap, so a match report
 * says nothing here (null) and a payment ends in "for".
 */
export function reportAbout(target: ReportTarget, label: string | null, more?: ReportMatches): string | null {
  if (target === "match" && more?.matches.length) return null;
  if (!label) return "About something that has since been removed";
  if (target === "match") return `About the match ${label.replace(/, 0(\d [A-Z][a-z]{2})$/, ", $1")}`;
  if (target === "player") return `About ${label}`;
  const m = /^(₹[\d,]+(?:\.\d+)?), (.+)$/.exec(label);
  if (!m) return `About the payment ${label}`;
  const day = /^0?(\d{1,2} [A-Z][a-z]{2})$/.exec(m[2])?.[1];
  const paid = more?.paid_at ? shortDay(more.paid_at) : day;
  const about = `About the ${m[1].replace(/\.00$/, "")} payment${paid ? ` of ${paid}` : ""}`;
  if (more?.matches.length) return `${about}, for`;
  return `${about}${day ? "" : ` in ${m[2]}`}${more ? ". Not linked to a match." : ""}`;
}

/** The latest three matches, oldest first, and how many more there are. */
export function reportMatchRows(more: ReportMatches | undefined, withTeam: boolean) {
  const all = more?.matches ?? [];
  return {
    rows: all.slice(-3).map((m) => ({ id: m.id, title: m.opponent ? `vs ${m.opponent}` : "Match", line: [withTeam ? more?.team_name : null, shortDate(m.match_date), m.venue].filter(Boolean).join(", ") })),
    others: Math.max(0, all.length - 3),
  };
}

/** CricSplit's step under a report: still waiting, being checked, or what was decided (owner, 27 Dec 2026). */
export function reportOutcome(r: { status: ReportStatus; resolution: string | null }, dispute: boolean): { did: string; says: string; hint?: string; waiting: boolean } {
  if (r.status === "open" || r.status === "looking")
    return { did: r.status === "looking" ? "is checking" : "will check it", says: "No decision yet", hint: dispute ? "Nothing changes until we decide" : undefined, waiting: true };
  return { did: "decided", says: r.resolution || REPORT_STATUS[r.status].label, waiting: false };
}
