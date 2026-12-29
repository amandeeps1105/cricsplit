import { formatRupees } from "./money/split";
import { fullDays } from "./match-view";

/** A player who paid more upfront in a match than his share, and how he got it back (match_paybacks). */
export interface PayBack {
  player_id: string;
  upfront_paise: number;
  share_paise: number;
  /** What the team still owes him for this match. */
  left_paise: number;
  /** `method` is null for teammates: only he, the captain, the treasurer and the admin see how it was paid. */
  paid_back: { date: string; amount_paise: number; method: string | null }[];
}

/** match_paybacks rows by player, amounts as numbers. No rows (or a database without it): an empty map. */
export function toPayBacks(rows: unknown) {
  return new Map(((rows ?? []) as PayBack[]).map((r): [string, PayBack] => [r.player_id, {
    player_id: r.player_id, upfront_paise: Number(r.upfront_paise), share_paise: Number(r.share_paise), left_paise: Number(r.left_paise),
    paid_back: (r.paid_back ?? []).map((p) => ({ ...p, amount_paise: Number(p.amount_paise) })),
  }]));
}

export interface PayBackLine { label: string; value: string; sub?: string }

const mode = (m: string | null) => (m === "upi" ? "UPI" : m === "cash" ? "Cash" : null);

/**
 * What the sign beside his amount says, and what a tap opens (owner, 29 Dec 2026).
 * "To get ₹30" while the team owes him; "Paid back" once he has it; "Settled" when it went to his other dues instead.
 */
export function payBackView(b: PayBack, opts: { you: boolean; costs: string[]; collector?: string | null }) {
  const back = b.paid_back.reduce((t, p) => t + p.amount_paise, 0);
  const used = Math.max(0, b.upfront_paise - b.share_paise - b.left_paise - back);
  const done = b.left_paise <= 0;
  const lines: PayBackLine[] = [
    { label: "Paid upfront", value: `${formatRupees(b.upfront_paise)}${opts.costs.length ? ` (${opts.costs.join(", ")})` : ""}` },
    { label: opts.you ? "Your share" : "Share", value: formatRupees(b.share_paise) },
  ];
  if (used > 0) lines.push({ label: "Used for other dues", value: formatRupees(used) });
  if (b.paid_back.length === 1) {
    const [p] = b.paid_back, how = mode(p.method);
    lines.push({ label: "Paid back", value: formatRupees(p.amount_paise) }, { label: "Date", value: fullDays([p.date]) });
    if (how) lines.push({ label: "Mode", value: how });
  } else {
    for (const p of b.paid_back)
      lines.push({ label: "Paid back", value: formatRupees(p.amount_paise), sub: [fullDays([p.date]), mode(p.method)].filter(Boolean).join(" | ") });
  }
  if (!done) lines.push({ label: "Still to pay back", value: formatRupees(b.left_paise) });
  return {
    done, lines,
    label: !done ? `To get ${formatRupees(b.left_paise)}` : back > 0 ? "Paid back" : "Settled",
    note: !done && opts.you && opts.collector ? `${opts.collector.split(" ")[0]} will pay you back` : null,
  };
}
