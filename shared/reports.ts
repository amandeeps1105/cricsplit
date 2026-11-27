/**
 * Reports and money disputes (security round, group 3b). The database decides
 * (`raise_report`, reasons checked there too); these are the words, the same on
 * the website and in the app.
 */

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
