import { formatRupees } from "./money/split";

/**
 * "This may be the same payment as another one" (owner, 2 Jan 2027; supabase/migrations/20270102110000_payment_doubts.sql). Only ever a
 * warning to the captain or treasurer: two real receipts can look almost the same, and his bank is what counts.
 */
export interface Doubt {
  /** picture: looks like another payment's screenshot. utr: same UTR. ref: another payment's CricSplit code. ref_other: another player's code. */
  kind: "picture" | "utr" | "ref" | "ref_other";
  player_id: string | null;
  full_name: string | null;
  amount_paise: number | string | null;
  paid_at: string | null;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** The warning, or null. `who`: whose payment it is now; `recording`: before he records it (otherwise it's In Review). */
export function doubtText(doubts: Doubt[], o: { who: string; recording: boolean }): string | null {
  if (doubts.length === 0) return null;
  const me = o.who.split(" ")[0];
  const lines = doubts.map((d) => {
    const name = d.full_name ?? "a former player";
    if (d.kind === "ref_other") return `The code in this screenshot is ${name}'s, not ${me}'s.`;
    const theirs = `${name}'s payment${d.amount_paise && d.paid_at ? ` (${formatRupees(Number(d.amount_paise))}, ${day(d.paid_at)})` : ""}`;
    if (d.kind === "utr") return `This UTR was already used for ${theirs}.`;
    if (d.kind === "ref") return `The code in this screenshot was already used for ${theirs}.`;
    return `This looks like the screenshot used for ${theirs}.`;
  });
  return `${[...new Set(lines)].join(" ")} ${o.recording ? "Record it only if your bank shows this money too." : "Check that your bank shows both before you approve."}`;
}
