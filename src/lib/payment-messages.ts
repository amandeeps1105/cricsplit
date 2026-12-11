import { rupeesText } from "./whatsapp";

/**
 * The words of the WhatsApp messages after a captain or treasurer records a payment
 * (owner, 11 Dec 2026). Pure, so the unit test checks every case.
 *
 *  - cricsplit_payment_recorded (money in): "Hi {{1}}, {{2}} has recorded your payment of {{3}} by {{4}}
 *    for {{5}}. Your balance left with {{6}} is {{7}}. …"
 *  - cricsplit_money_sent (pay-back in cash, as approved by Meta): "Hi {{1}}, {{2}} has recorded that {{3}} paid
 *    you {{4}} by {{5}} as team owed you for {{6}}. The team now owes you {{7}}. …" ({{5}} "Cash"; {{6}} the
 *    match(es) it settles)
 *  - cricsplit_money_sent_screenshot (pay-back by UPI, the screenshot as the header image; as approved): "Hi {{1}},
 *    {{2}} has recorded that {{3}} paid you {{4}} by UPI as the team owed you for {{5}}. The payment screenshot is
 *    above. The team now owes you {{6}}. …" ({{5}} the match(es) it settles)
 *  - cricsplit_payment_recorded (as approved): "Hi {{1}}, {{2}} has recorded your payment of {{3}} by {{4}} for {{5}}.
 *    Your balance left with {{6}} is {{7}}. …"
 */

export interface RecordedPayment {
  first_name: string | null;
  recorder_name: string | null;
  team_name: string;
  direction: "in" | "out";
  method: "upi" | "cash";
  amount_paise: number;
  left_paise: number;
  owed_back_paise: number;
  proof_path: string | null;
  /** The matches this money cleared (money in) or settles (a pay-back), oldest first. */
  matches: { match_date: string; opponent: string | null }[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "₹1,105" */
export const rupees = (paise: number) => `₹${rupeesText(paise)}`;

/** "Sky Hawks vs Delhi Dominators (28 Nov)", or "the Sky Hawks match on 28 Nov" with no opponent. */
export function matchText(team: string, m: { match_date: string; opponent: string | null }) {
  const [, month, day] = m.match_date.split("-").map(Number);
  const when = `${day} ${MONTHS[month - 1]}`;
  return m.opponent?.trim() ? `${team} vs ${m.opponent.trim()} (${when})` : `the ${team} match on ${when}`;
}

/** What the money was for: one match, several (the newest named), or money kept as credit. */
export function paidForText(team: string, matches: RecordedPayment["matches"]) {
  if (!matches.length) return `your ${team} balance`;
  const latest = matchText(team, matches[matches.length - 1]);
  return matches.length === 1 ? latest : `${matches.length} matches, latest ${latest}`;
}

export type RecordedMessage =
  | { kind: "payment_recorded" | "money_sent"; body: string[] }
  | { kind: "money_sent_screenshot"; body: string[]; proofPath: string };

/** Which template and its values; null when there's nothing to send (a UPI pay-back without its screenshot). */
export function recordedMessage(d: RecordedPayment): RecordedMessage | null {
  const name = d.first_name?.trim() || "there";
  const by = d.recorder_name?.trim() || "Your captain";
  const amount = rupees(Number(d.amount_paise));
  if (d.direction === "in") {
    return {
      kind: "payment_recorded",
      body: [name, by, amount, d.method === "upi" ? "UPI" : "cash", paidForText(d.team_name, d.matches ?? []), d.team_name,
        rupees(Number(d.left_paise))],
    };
  }
  const owed = rupees(Number(d.owed_back_paise));
  if (d.method === "cash") {
    return { kind: "money_sent", body: [name, by, d.team_name, amount, "Cash", paidForText(d.team_name, d.matches ?? []), owed] };
  }
  if (!d.proof_path) return null;
  return { kind: "money_sent_screenshot", body: [name, by, d.team_name, amount, paidForText(d.team_name, d.matches ?? []), owed], proofPath: d.proof_path };
}

/**
 * cricsplit_match_owed (11 Dec 2026), at finalizing, for a player the team owes for this match:
 * "Hi {{1}}, {{2}} is finalized. You paid {{3}} upfront and your share is {{4}}, so the team owes you {{5}}
 * for this match. {{6}} will pay you back once the others have paid." Button: /teams/<team id>.
 */
export interface MatchOwed {
  first_name: string | null; team_name: string; opponent: string | null; match_date: string;
  upfront_paise: number; share_paise: number; owed_paise: number; collector_name: string | null; team_id: string;
}
export function matchOwedMessage(d: MatchOwed) {
  return {
    body: [d.first_name?.trim() || "there", matchText(d.team_name, d), rupees(Number(d.upfront_paise)), rupees(Number(d.share_paise)),
      rupees(Number(d.owed_paise)), d.collector_name?.trim() || "Your captain"],
    urlSuffix: `teams/${d.team_id}`,
  };
}
