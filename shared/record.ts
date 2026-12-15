import { formatRupees } from "./money/split";

/**
 * Recording a payment by hand (sections T2 and T3, 5 Dec 2026): the words the website and the
 * app share. A recorded payment is approved at once, so the captain checks it first; money still
 * clears the player's oldest unpaid match first ("For which match?" only narrows the list).
 */

/** What a player still owes for one finalized match (team_open_dues; oldest first by `ord`). */
export interface OpenDue {
  player_id: string;
  match_id: string;
  opponent: string | null;
  match_date: string;
  ord: number;
  amt: number;
  left_paise: number;
  review_paise: number;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "vs ABC XI, 4 Dec" */
export function matchLabel(d: Pick<OpenDue, "opponent" | "match_date">) {
  const [, m, day] = d.match_date.split("-").map(Number);
  return `vs ${d.opponent || "TBD"}, ${day} ${MONTHS[m - 1]}`;
}

/** Where a payment will count: money clears the player's oldest unpaid match first (option A, 5 Dec). */
export function whereItGoes(dues: OpenDue[], amount: number) {
  let rest = amount;
  const parts: { due: OpenDue; take: number }[] = [];
  for (const due of [...dues].sort((a, b) => a.ord - b.ord)) {
    if (rest <= 0) break;
    const take = Math.min(rest, due.left_paise);
    parts.push({ due, take });
    rest -= take;
  }
  return { parts, extra: Math.max(0, rest) };
}

/**
 * Matches still owed for the "For which match?" picker, with what's left and how many players. Keeps
 * team_open_dues' order (newest first); `ord` counts per player, so it can't order matches.
 */
export function openMatches(dues: OpenDue[]) {
  return [...new Map(dues.map((d) => [d.match_id, d])).values()]
    .map((m) => {
      const rows = dues.filter((d) => d.match_id === m.match_id);
      return { ...m, left: rows.reduce((t, d) => t + d.left_paise, 0), count: rows.length };
    });
}

/** The picker's line: "vs ABC XI, 4 Dec · ₹40 left (3 players)". */
export const openMatchLabel = (m: ReturnType<typeof openMatches>[number]) =>
  `${matchLabel(m)} · ${formatRupees(m.left)} left (${m.count} ${m.count === 1 ? "player" : "players"})`;

/**
 * "Check before you record": the payment written out before it saves (the website's recordCheck,
 * as plain text for the app). Warns when the player already has the same amount In Review, or when
 * an older match takes the money before the one picked.
 */
export function recordCheckText(o: {
  direction: "in" | "out";
  amount: number;
  who: string;
  upi: boolean;
  hasProof: boolean;
  /** Amounts this player has In Review (money in only). */
  inReview?: number[];
  /** This player's open dues (money in only). */
  dues?: OpenDue[];
  /** The match picked under "For which match?". */
  forMatch?: string;
  /** Pay-back: which match(es) it's for ("For vs Lions, 4 Dec"; 11 Dec 2026). */
  forText?: string | null;
}) {
  const first = o.who.split(" ")[0];
  // A pay-back's screenshot goes to the player on WhatsApp (11 Dec 2026).
  const proof = o.upi
    ? (o.hasProof ? (o.direction === "out" ? `, screenshot added (it goes to ${first} on WhatsApp)` : ", screenshot added") : ", no screenshot")
    : "";
  if (o.direction === "out") {
    return {
      title: "Check before you record",
      summary: `${formatRupees(o.amount)} paid back to ${o.who} by ${o.upi ? "UPI" : "cash"}${proof}.`,
      countsFor: (o.forText ? `${o.forText}.` : null) as string | null,
      question: "It's saved straight away. Are the player, amount and method right?",
      warning: null as string | null,
      yes: "Yes, record it",
    };
  }
  const mine = o.dues ?? [];
  const goes = mine.length ? whereItGoes(mine, o.amount) : null;
  const pickedDue = mine.find((d) => d.match_id === o.forMatch);
  const pickedTake = goes?.parts.find((p) => p.due.match_id === o.forMatch)?.take ?? 0;
  const older = goes?.parts.filter((p) => p.due.match_id !== o.forMatch && p.due.ord < (pickedDue?.ord ?? 0)) ?? [];
  const elsewhere = pickedDue && pickedTake < pickedDue.left_paise && older.length
    ? `${first} also owes for older matches, so this clears ${older.map((p) => matchLabel(p.due)).join(" and ")} first. `
      + `${matchLabel(pickedDue)} will still show ${formatRupees(pickedDue.left_paise - pickedTake)} left.`
    : null;
  const same = (o.inReview ?? []).includes(o.amount)
    ? `${first} already submitted ${formatRupees(o.amount)} that's waiting for approval. If it's the same money, go back and approve that one instead.`
    : null;
  const countsFor = goes && goes.parts.length > 0
    ? `Counts for: ${goes.parts.map((p) => `${matchLabel(p.due)} (${formatRupees(p.take)})`).join(", ")}`
      + `${goes.extra > 0 ? `, and ${formatRupees(goes.extra)} more than ${first} owes, kept as credit for his next matches` : ""}.`
    : null;
  return {
    title: "Check before you record",
    summary: `${formatRupees(o.amount)} from ${o.who}, paid by ${o.upi ? "UPI" : "cash"}${proof}.`,
    countsFor,
    question: `This is approved straight away and comes off what ${first} owes. Are the player, amount and method right?`,
    warning: [elsewhere, same].filter(Boolean).join(" ") || null,
    yes: "Yes, record it",
  };
}
