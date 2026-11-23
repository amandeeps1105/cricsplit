/**
 * What the match screen shows, worked out the same way on the website
 * (src/app/matches/[id]/page.tsx) and in the app. Pure: no React, no database.
 */

export type Category = "ground" | "balls" | "umpire" | "food" | "drinks" | "travel" | "equipment" | "other";

export interface MatchExpense {
  id: string;
  amount_paise: number;
  category: Category;
  description: string | null;
  paid_by: string;
  split_type: "all" | "selected" | "single";
  adjustment_id?: string | null;
}

export interface MatchShare {
  expense_id: string;
  player_id: string;
  amount_paise: number;
  adjustment: "none" | "fixed" | "waived" | "charged";
  fixed_paise?: number | null;
  adjustment_reason?: string | null;
}

export interface MatchParticipant { player_id: string; waived: boolean; waive_reason: string | null }

export interface MyLine { id: string; description: string | null; category: Category; amount: number; mine: number; how: string }

export function matchView<E extends MatchExpense>(opts: {
  expenses: E[]; shares: MatchShare[]; participants: MatchParticipant[]; me: string | null;
}) {
  const { expenses, shares, participants, me } = opts;
  // The match's own costs (adjustments are listed on their own).
  const costs = expenses.filter((e) => !e.adjustment_id);
  const total = costs.reduce((s, e) => s + e.amount_paise, 0);
  const perPlayer = new Map<string, number>();
  for (const s of shares) perPlayer.set(s.player_id, (perPlayer.get(s.player_id) ?? 0) + s.amount_paise);
  const reduced = new Set(shares.filter((s) => s.adjustment === "fixed").map((s) => s.player_id));
  const myShare = me ? perPlayer.get(me) : undefined;
  const paying = participants.filter((p) => !p.waived).length;
  // "How we got your share": each cost, what it was divided by, and my part of it.
  const myLines: MyLine[] = me && myShare !== undefined
    ? costs.flatMap((e) => {
        const mine = shares.find((x) => x.expense_id === e.id && x.player_id === me);
        if (!mine) return [];
        // Players only see their own shares, so the divisor is shown only for an even split among
        // everyone who paid (rounding to the paisa allowed); otherwise just "shared".
        const even = e.split_type === "all" && paying > 0 && Math.abs(mine.amount_paise * paying - e.amount_paise) <= paying;
        return [{
          id: e.id, description: e.description || null, category: e.category, amount: e.amount_paise, mine: mine.amount_paise,
          how: mine.adjustment === "fixed" ? "fixed amount" : e.split_type === "single" ? "just you" : even ? `÷ ${paying}` : "shared",
        }];
      })
    : [];
  // Where the match money went, largest first (the cost bar).
  const byCategory = [...costs.reduce((m, e) => m.set(e.category, (m.get(e.category) ?? 0) + e.amount_paise), new Map<Category, number>())]
    .sort((a, b) => b[1] - a[1]);
  /** "Split among 9", "3 of 11 players", "Rahul Sharma only". */
  function splitLabel(e: MatchExpense, name: (id: string) => string) {
    const ss = shares.filter((s) => s.expense_id === e.id);
    if (e.split_type === "single") return `${ss[0] ? name(ss[0].player_id) : "One player"} only`;
    const n = ss.filter((s) => s.amount_paise > 0).length;
    return e.split_type === "all" ? `Split among ${n}` : `${n} of ${participants.length} players`;
  }
  return { costs, total, perPlayer, reduced, myShare, paying, myLines, byCategory, splitLabel };
}

/** Whether a player has paid his share of this match (match_paid_status). */
export type PaidStatus = "paid" | "review" | "part" | "unpaid" | "collector";
export const PAID_LOOK: Record<PaidStatus, { tone: "green" | "gold" | "neutral" | "red"; text: string }> = {
  paid: { tone: "green", text: "Paid" },
  review: { tone: "gold", text: "In Review" },
  part: { tone: "neutral", text: "Part paid" },
  unpaid: { tone: "red", text: "Not paid" },
  collector: { tone: "neutral", text: "Collects" },
};

/** Colours for each cost on the dark card (readable on it in both themes). */
export const COST_COLOURS = ["#ff8fb8", "#ffc978", "#7febc4", "#8faeff", "#c79bff", "#f7a072", "#9be7ff"];

/** The amount keypad on Add a cost: what one key press does to the typed amount. */
export function padPress(v: string, k: string) {
  if (k === "back") return v.slice(0, -1);
  if (k === ".") return v.includes(".") ? v : (v || "0") + ".";
  const [r, d] = v.split(".");
  if (d !== undefined && d.length >= 2) return v; // paise: two digits at most
  if (d === undefined && r.replace(/^0+/, "").length >= 6) return v; // up to ₹9,99,999
  return v === "0" ? k : v + k;
}

/** "₹409 each" on the amount card, when everyone paying pays the same (to the rupee). */
export function perHead(shares: Map<string, number> | null) {
  const paying = shares ? [...shares.values()].filter((v) => v > 0) : [];
  if (paying.length < 2) return null;
  const lo = Math.min(...paying), hi = Math.max(...paying);
  return hi - lo < 100 ? Math.round(paying.reduce((t, v) => t + v, 0) / paying.length / 100) * 100 : null;
}
