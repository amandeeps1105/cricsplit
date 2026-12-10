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

export interface MatchParticipant {
  player_id: string;
  waived: boolean;
  waive_reason: string | null;
  /** Why the last whole-match waiver was removed (optional) and when; cleared when he's waived again. */
  unwaive_reason?: string | null;
  unwaived_at?: string | null;
}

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
        // Divided among the players paying this cost in full, after any reduced fees (waived players aren't counted).
        const its = shares.filter((x) => x.expense_id === e.id);
        const full = its.filter((x) => x.adjustment !== "fixed" && x.adjustment !== "waived" && x.amount_paise > 0).length;
        const fixedSum = its.filter((x) => x.adjustment === "fixed").reduce((t, x) => t + x.amount_paise, 0);
        const even = e.split_type === "all" && full > 0 && Math.abs(mine.amount_paise * full - (e.amount_paise - fixedSum)) <= full;
        return [{
          id: e.id, description: e.description || null, category: e.category, amount: e.amount_paise, mine: mine.amount_paise,
          how: mine.adjustment === "fixed" ? "fixed amount" : e.split_type === "single" ? "just you"
            : even ? `÷ ${full}${fixedSum > 0 ? " after reduced fees" : ""}` : "shared",
        }];
      })
    : [];
  // Where the match money went, largest first (the cost bar).
  const byCategory = [...costs.reduce((m, e) => m.set(e.category, (m.get(e.category) ?? 0) + e.amount_paise), new Map<Category, number>())]
    .sort((a, b) => b[1] - a[1]);
  /** "All" (everyone who played pays), "Split among 3 of 5 players", "Rahul Sharma only" (owner, 10 Dec 2026). */
  function splitLabel(e: MatchExpense, name: (id: string) => string) {
    const ss = shares.filter((s) => s.expense_id === e.id);
    if (e.split_type === "single") return `${ss[0] ? name(ss[0].player_id) : "One player"} only`;
    const n = ss.filter((s) => s.amount_paise > 0).length;
    return n === participants.length ? "All" : `Split among ${n} of ${participants.length} players`;
  }
  // The amount card's line: everyone waived (whole match or any cost) and everyone with a reduced fee.
  const costIds = new Set(costs.map((e) => e.id));
  const waivedSet = new Set([
    ...participants.filter((p) => p.waived).map((p) => p.player_id),
    ...shares.filter((x) => x.adjustment === "waived" && costIds.has(x.expense_id)).map((x) => x.player_id),
  ]);
  const reducedSet = new Set(shares.filter((x) => x.adjustment === "fixed" && costIds.has(x.expense_id)).map((x) => x.player_id));
  const waiverSummary = waivedSet.size + reducedSet.size === 0 ? "Nobody waived"
    : [waivedSet.size && `${waivedSet.size} waived`, reducedSet.size && `${reducedSet.size} reduced`].filter(Boolean).join(" · ");
  return { costs, total, perPlayer, reduced, myShare, paying, myLines, byCategory, splitLabel, waiverSummary };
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

// ---------------------------------------------------------------------------
// "Who owes what" on a finalized match (25 Nov 2026), website and app alike.
// ---------------------------------------------------------------------------

/** One player's payment state on this match (match_pay_details). */
export interface PayDetail {
  player_id: string;
  status: PaidStatus;
  amt: number;
  paid: number;
  /** Dates of the payments that covered his share ("2026-11-12"); everyone who played sees them. */
  paid_dates: string[] | null;
  /** How they were paid ("gpay", "cash"…): captain, treasurer and admin only. */
  methods: string[] | null;
  /** When his In Review payment was sent: captain, treasurer and admin only. */
  review_since: string | null;
}

export interface WhoOwesRow {
  player_id: string;
  name: string;
  you: boolean;
  amount: number | undefined;
  status: PaidStatus | undefined;
  waived: boolean;
  /**
   * The waiver lines, as everyone who sees this row sees them (and the match PDF, public.waiver_notes):
   * "Waived: Birthday" (whole match, gold), "Waiver removed: Waived by mistake", "Waived (Ground): Injured",
   * "Reduced from ₹510 (Balls): Student / not earning". Old waivers without a reason: just "Waived".
   */
  notes: { text: string; gold: boolean }[];
  /** "Paid 12 & 18 Nov · Google Pay" */
  paidText: string | null;
  /** "₹300 of ₹510 paid · ₹210 left" */
  partText: string | null;
  /** "In Review since 14 Nov" */
  reviewText: string | null;
  /** "+₹50 Balls (9 Nov)" for extra costs (and "−₹100 …" for refunds) added after the match. */
  extras: string[];
  /** "Paid ₹5,600 upfront (Ground)" */
  upfrontText: string | null;
  /** For a player who paid something upfront: "₹79 share − ₹50 paid upfront = ₹29 to pay" (owner, 10 Dec 2026). */
  netText: string | null;
  /** For the collector: "Collected ₹4,080 so far" */
  collectedText: string | null;
}

const IST_DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const day = (iso: string) => IST_DAY.format(new Date(iso.length === 10 ? `${iso}T12:00:00+05:30` : iso));
export const CAT_LABEL: Record<Category, string> = {
  ground: "Ground Fee", balls: "Balls", umpire: "Umpire", food: "Food", drinks: "Drinks", travel: "Travel", equipment: "Equipment", other: "Other",
};
const rupees = (paise: number) => `₹${(Math.abs(paise) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** "12 Nov", "12 & 18 Nov", "12, 15 & 18 Nov", "30 Nov & 2 Dec" */
export function joinDays(dates: string[]) {
  const parts = dates.map((d) => day(d).split(" "));
  const sameMonth = parts.every((p) => p[1] === parts[0][1]);
  const items = sameMonth ? parts.map((p, i) => (i === parts.length - 1 ? p.join(" ") : p[0])) : parts.map((p) => p.join(" "));
  return items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} & ${items[items.length - 1]}`;
}

const LONG_DAY = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });
/** "8 December, 2026", "8 & 9 December, 2026", "30 November & 2 December, 2026" (owner, 9 Dec 2026). */
export function fullDays(dates: string[]) {
  const parts = dates.map((d) => {
    const bits = LONG_DAY.formatToParts(new Date(d.length === 10 ? `${d}T12:00:00+05:30` : d));
    const get = (t: string) => bits.find((b) => b.type === t)?.value ?? "";
    return { d: get("day"), m: get("month"), y: get("year") };
  });
  const join = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} & ${xs[xs.length - 1]}`);
  const years = [...new Set(parts.map((p) => p.y))];
  return years.map((y) => {
    const inYear = parts.filter((p) => p.y === y);
    const months = [...new Set(inYear.map((p) => p.m))];
    return `${join(months.map((m) => `${join(inYear.filter((p) => p.m === m).map((p) => p.d))} ${m}`))}, ${y}`;
  }).join(" & ");
}

/** "Google Pay", "Cash", "UPI" from match_pay_details' method values. */
export function methodLabel(m: string, appLabel: (app: string) => string | undefined) {
  if (m === "cash") return "Cash";
  if (m === "upi") return "UPI";
  return appLabel(m) ?? "UPI";
}

const ORDER: Record<string, number> = { collector: 0, unpaid: 1, part: 2, review: 3, paid: 4 };

/** Sorts names like people expect: "Player 2" before "Player 10". */
export const byName = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });

/**
 * The rows of "Who owes what": collector first, then not paid, part paid, In Review, paid,
 * and players with nothing to pay last; names in natural order within each group.
 */
export function whoOwes(opts: {
  participants: MatchParticipant[];
  expenses: MatchExpense[];
  shares: MatchShare[];
  details: PayDetail[];
  /** When each adjustment was added (id → ISO time). */
  adjustmentDates: Map<string, string>;
  name: (id: string) => string;
  me: string | null;
  appLabel: (app: string) => string | undefined;
}): WhoOwesRow[] {
  const { participants, expenses, shares, details, adjustmentDates, name, me, appLabel } = opts;
  const byId = new Map(expenses.map((e) => [e.id, e]));
  const detail = new Map(details.map((d) => [d.player_id, d]));
  const perPlayer = new Map<string, number>();
  for (const s of shares) perPlayer.set(s.player_id, (perPlayer.get(s.player_id) ?? 0) + s.amount_paise);
  const collected = details.filter((d) => d.status !== "collector").reduce((t, d) => t + d.paid, 0);

  const rows = participants.map((p): WhoOwesRow => {
    const id = p.player_id;
    const d = detail.get(id);
    const mine = shares.filter((s) => s.player_id === id);
    const notes: WhoOwesRow["notes"] = [];
    if (p.waived) notes.push({ text: `Waived${p.waive_reason ? `: ${p.waive_reason}` : ""}`, gold: true });
    else if (p.unwaived_at) notes.push({ text: `Waiver removed${p.unwaive_reason ? `: ${p.unwaive_reason}` : ""}`, gold: false });
    for (const e of expenses) {
      if (e.adjustment_id) continue;
      const s = mine.find((x) => x.expense_id === e.id);
      if (!s || (s.adjustment !== "waived" && s.adjustment !== "fixed")) continue;
      // Waived: just which cost. Reduced: by how much, against what he'd have paid without the reduction
      // (the cost less the others' reduced fees, shared among the other full payers and him; owner, 9 Dec 2026).
      const others = shares.filter((x) => x.expense_id === e.id && x.player_id !== id);
      const fixedOthers = others.filter((x) => x.adjustment === "fixed").reduce((t, x) => t + x.amount_paise, 0);
      const payers = others.filter((x) => (x.adjustment === "none" || x.adjustment === "charged") && x.amount_paise > 0).length;
      const normal = Math.round((e.amount_paise - fixedOthers) / (payers + 1));
      const what = s.adjustment === "waived" ? "Waived" : normal > s.amount_paise ? `Reduced ${rupees(normal - s.amount_paise)}` : "Reduced fee";
      notes.push({ text: `${what} (${CAT_LABEL[e.category]})${s.adjustment_reason ? `: ${s.adjustment_reason}` : ""}`, gold: s.adjustment === "waived" });
    }
    const extras = mine.flatMap((s) => {
      const e = byId.get(s.expense_id);
      if (!e?.adjustment_id || s.amount_paise === 0) return [];
      const when = adjustmentDates.get(e.adjustment_id);
      return [`${s.amount_paise > 0 ? "+" : "−"}${rupees(s.amount_paise)} ${e.description || CAT_LABEL[e.category]}${when ? ` (${day(when)})` : ""}`];
    });
    const upfront = expenses.filter((e) => e.paid_by === id && !e.adjustment_id && e.amount_paise > 0);
    const upfrontTotal = upfront.reduce((t, e) => t + e.amount_paise, 0);
    const upfrontText = upfrontTotal > 0
      ? `Paid ${rupees(upfrontTotal)} upfront (${[...new Set(upfront.map((e) => e.description || CAT_LABEL[e.category]))].join(", ")})`
      : null;
    // The match's own costs only (adjustments are listed on their own lines).
    const share = mine.filter((x) => !byId.get(x.expense_id)?.adjustment_id).reduce((t, x) => t + x.amount_paise, 0);
    const net = share - upfrontTotal;
    const netText = upfrontTotal > 0
      ? `${rupees(share)} share − ${rupees(upfrontTotal)} paid upfront = ${net > 0 ? `${rupees(net)} to pay` : net < 0 ? `team owes ${id === me ? "you" : "him"} ${rupees(-net)}` : "nothing to pay"}`
      : null;
    const isCollector = d?.status === "collector";
    const methods = d?.methods?.length ? ` · ${[...new Set(d.methods.map((m) => methodLabel(m, appLabel)))].join(", ")}` : "";
    return {
      player_id: id,
      name: name(id),
      you: id === me,
      amount: perPlayer.get(id),
      status: d?.status,
      waived: p.waived,
      notes,
      // Fully paid: the green "Paid" tag says it, so just the date(s) and how; part paid keeps the word.
      paidText: !isCollector && d?.paid_dates?.length ? `${d.status === "paid" ? "" : "Paid "}${fullDays(d.paid_dates)}${methods}` : null,
      partText: d && d.status !== "collector" && d.paid > 0 && d.paid < d.amt
        ? `${rupees(d.paid)} of ${rupees(d.amt)} paid · ${rupees(d.amt - d.paid)} left` : null,
      reviewText: d?.review_since && (d.status === "review" || d.status === "part" || d.status === "unpaid") ? `In Review since ${day(d.review_since)}` : null,
      extras,
      upfrontText,
      netText,
      collectedText: isCollector ? `Collected ${rupees(collected)} so far` : null,
    };
  });
  const rank = (r: WhoOwesRow) => (r.status ? ORDER[r.status] : 9) + ((r.amount ?? 0) <= 0 && r.status !== "collector" ? 10 : 0);
  return rows.sort((a, b) => rank(a) - rank(b) || byName(a.name, b.name));
}
