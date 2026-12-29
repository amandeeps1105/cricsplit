/**
 * "How the split works" (owner, 10 Dec 2026): for everyone who played, each cost of a finalized match explained in
 * plain words, by name: who paid it, who shared it, who was waived or reduced and why, and the sum behind each
 * amount. Written from the amounts actually saved, so older matches (rounded to the nearest rupee, or with all the
 * leftover rupees on the captain) read correctly too. Same text on the website and in the app. Pure: no React, no database.
 */
import { formatRupees } from "./money/split";
import { CAT_LABEL, type MatchExpense, type MatchParticipant, type MatchShare } from "./match-view";

export interface ExplainPerson {
  player_id: string;
  name: string;
  amount: number;
  /** "Reduced to ₹10: Student / not earning", "Waived: Player of the match", "Match fee waived", "Charged anyway". */
  note: string | null;
  you: boolean;
}

export interface CostExplain {
  id: string;
  title: string;
  amount: number;
  /** "You paid ₹3 for it, so the team pays you back." The reader is "you", everyone else by name (owner, 29 Dec 2026). */
  paidText: string;
  /** One or two sentences: who shared it, then the sum. */
  sentences: string[];
  people: ExplainPerson[];
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en", { sensitivity: "base" });
const players = (n: number) => `${n} player${n === 1 ? "" : "s"}`;
const list = (names: string[]) => names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** One person as the start of a sentence with what he does: "You pay", "Rahul pays". */
const doer = (p: ExplainPerson) => (p.you ? "You pay" : `${p.name} pays`);
/** Names inside a sentence, the reader as "you". */
const names = (who: ExplainPerson[]) => list(who.map((p) => (p.you ? "you" : p.name)));
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function explainCosts(opts: {
  costs: MatchExpense[]; shares: MatchShare[]; participants: MatchParticipant[];
  name: (id: string) => string; me: string | null;
}): CostExplain[] {
  const { costs, shares, participants, name, me } = opts;
  const played = participants.length;
  const matchWaived = new Map(participants.map((p) => [p.player_id, p]));

  return costs.filter((e) => !e.adjustment_id).map((e) => {
    const its = shares.filter((s) => s.expense_id === e.id);
    const people: ExplainPerson[] = its.map((s) => {
      const mp = matchWaived.get(s.player_id);
      const why = (r: string | null | undefined) => (r ? `: ${r}` : "");
      let note: string | null = null;
      if (s.adjustment === "fixed") note = `Reduced to ${formatRupees(s.amount_paise)}${why(s.adjustment_reason)}`;
      else if (s.adjustment === "waived") note = `Waived${why(s.adjustment_reason)}`;
      else if (s.adjustment === "charged") note = "Charged anyway (match fee waived)";
      else if (s.amount_paise === 0 && e.split_type !== "single") note = `Match fee waived${why(mp?.waive_reason)}`;
      return { player_id: s.player_id, name: name(s.player_id), amount: s.amount_paise, note, you: s.player_id === me };
    }).sort(byName);

    const sentences: string[] = [];
    if (e.split_type === "single") {
      sentences.push(`Charged to ${people.length ? names(people.slice(0, 1)) : "one player"} only: ${formatRupees(e.amount_paise)}.`);
    } else {
      // The names are in the list under it (owner, 10 Dec 2026).
      sentences.push(e.split_type === "all" ? "Shared by everyone who played." : `Shared by ${people.length} of the ${played} who played.`);

      const fixed = its.filter((s) => s.adjustment === "fixed");
      const fixedSum = fixed.reduce((t, s) => t + s.amount_paise, 0);
      const payers = people.filter((p) => p.amount > 0 && !p.note?.startsWith("Reduced"));
      const waived = people.filter((p) => p.amount === 0 && !p.note?.startsWith("Reduced")).length;
      const left = e.amount_paise - fixedSum;
      const n = payers.length;

      if (n === 0) {
        sentences.push("Nobody pays a normal share of this cost.");
      } else {
        const start = `${fixedSum > 0 ? `${formatRupees(e.amount_paise)} less ${formatRupees(fixedSum)} in reduced fees leaves ${formatRupees(left)}` : formatRupees(left)}`
          + ` for ${players(n)}${waived > 0 ? ` (${waived} waived)` : ""}`;
        const exact = Math.round(left / n);
        const counts = new Map<number, ExplainPerson[]>();
        for (const p of payers) counts.set(p.amount, [...(counts.get(p.amount) ?? []), p]);
        if (n === 1) {
          sentences.push(`${start}: ${doer(payers[0])} all of it.`);
        } else if (counts.size === 1) {
          sentences.push(`${start}: ${formatRupees(payers[0].amount)} each.`);
        } else {
          // The usual amount (most players pay it); whoever differs took the rounding so it adds up.
          const down = Math.floor(left / n / 100) * 100;
          const base = [...counts.entries()].sort((a, b) => b[1].length - a[1].length || (a[0] === down ? -1 : b[0] === down ? 1 : a[0] - b[0]))[0][0];
          const odd = payers.filter((p) => p.amount !== base);
          const more = odd.every((p) => p.amount > base);
          const diff = odd.reduce((t, p) => t + Math.abs(p.amount - base), 0);
          const oddPay = odd.length === 1 ? doer(odd[0]) : `${capital(names(odd))} pay`;
          // Leftover rupees shared out ₹1 each (owner, 18 Dec 2026): everyone is within ₹1 of the rounded-down share,
          // the captain also takes the paise. One player with all of the extra reads as before.
          const sharedOut = !(more && odd.length === 1) && payers.every((p) => p.amount >= down && p.amount < down + 200);
          sentences.push(sharedOut
            ? `${start}: about ${formatRupees(exact)} each. ${capital(list([...counts.entries()].sort((a, b) => b[0] - a[0]).map(([amount, who]) =>
                `${who.length <= 2 ? names(who) : players(who.length)} ${who.length === 1 && !who[0].you ? "pays" : "pay"} ${formatRupees(amount)}`)))}, so it adds up.`
            : more
            ? `${start}: ${formatRupees(exact)} each, rounded down to ${formatRupees(base)}. ${oddPay} the extra ${formatRupees(diff)} so it adds up.`
            : `${start}: ${formatRupees(exact)} each, rounded up to ${formatRupees(base)}. ${oddPay} ${formatRupees(diff)} less so it adds up.`);
        }
      }
    }
    return {
      id: e.id,
      title: e.description || CAT_LABEL[e.category],
      amount: e.amount_paise,
      paidText: e.paid_by === me ? `You paid ${formatRupees(e.amount_paise)} for it, so the team pays you back.`
        : `${name(e.paid_by)} paid ${formatRupees(e.amount_paise)} for it, so the team pays him back.`,
      sentences,
      people,
    };
  });
}

/** The reader's own sum for the match's costs: his share, less what he paid upfront. Null if he had no part. */
export function mySum(opts: { costs: MatchExpense[]; shares: MatchShare[]; me: string | null; /** He collects the team's money. */ collects?: boolean }) {
  const { costs, shares, me, collects = false } = opts;
  if (!me) return null;
  const own = costs.filter((e) => !e.adjustment_id);
  const share = shares.filter((s) => s.player_id === me && own.some((e) => e.id === s.expense_id)).reduce((t, s) => t + s.amount_paise, 0);
  const upfront = own.filter((e) => e.paid_by === me).reduce((t, e) => t + e.amount_paise, 0);
  const inIt = shares.some((s) => s.player_id === me && own.some((e) => e.id === s.expense_id)) || upfront > 0;
  if (!inIt) return null;
  const net = share - upfront;
  const text = upfront > 0
    ? `Your share ${formatRupees(share)} − paid upfront ${formatRupees(upfront)} = ${net > 0 ? `you owe ${formatRupees(net)}` : net < 0 ? (collects ? `you keep ${formatRupees(-net)} from what players pay` : `the team owes you ${formatRupees(-net)}`) : "nothing to pay"}${net < 0 && collects ? "" : " for this match's costs"}.`
    : `Your share of this match's costs: ${formatRupees(share)}.`;
  return { share, upfront, net, text };
}

export interface SplitTableCell { amount: number | null; mark: "reduced" | "waived" | null }
export interface SplitTableRow {
  player_id: string; name: string; you: boolean;
  cells: SplitTableCell[]; share: number; upfront: number; net: number;
}
export interface SplitTable {
  columns: { id: string; label: string; amount: number }[];
  rows: SplitTableRow[];
  totals: { cells: number[]; share: number; upfront: number };
}

/**
 * "Understand the Split Better" (owner, 11 Dec 2026): the match as a table, players down the side, only this match's
 * costs across the top, then each player's share, what he paid upfront and what he owes or is owed. From saved amounts.
 */
export function splitTable(opts: {
  costs: MatchExpense[]; shares: MatchShare[]; participants: MatchParticipant[];
  name: (id: string) => string; me: string | null;
}): SplitTable {
  const { costs, shares, participants, name, me } = opts;
  const own = costs.filter((e) => !e.adjustment_id);
  const seen = new Map<string, number>();
  const columns = own.map((e) => {
    const base = e.description || CAT_LABEL[e.category];
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { id: e.id, label: n > 1 ? `${base} ${n}` : base, amount: e.amount_paise };
  });
  const ids = [...new Set([...participants.map((p) => p.player_id), ...own.map((e) => e.paid_by)])];
  const rows = ids.map((id): SplitTableRow => {
    const cells = own.map((e): SplitTableCell => {
      const s = shares.find((x) => x.expense_id === e.id && x.player_id === id);
      if (!s) return { amount: null, mark: null };
      const mark = s.adjustment === "fixed" ? "reduced" : s.amount_paise === 0 && e.split_type !== "single" ? "waived" : null;
      return { amount: s.amount_paise, mark };
    });
    const share = cells.reduce((t, c) => t + (c.amount ?? 0), 0);
    const upfront = own.filter((e) => e.paid_by === id).reduce((t, e) => t + e.amount_paise, 0);
    return { player_id: id, name: name(id), you: id === me, cells, share, upfront, net: share - upfront };
  }).sort(byName);
  return {
    columns,
    rows,
    totals: {
      cells: own.map((e) => e.amount_paise),
      share: rows.reduce((t, r) => t + r.share, 0),
      upfront: own.reduce((t, e) => t + e.amount_paise, 0),
    },
  };
}

/** The reader's own name when nobody else in the team has the same one: extra costs carry only the payer's name. */
export function onlyMine(roster: { player_id: string; full_name: string }[], me: string | null): string | null {
  const mine = roster.find((r) => r.player_id === me)?.full_name ?? null;
  return mine && roster.filter((r) => r.full_name === mine).length === 1 ? mine : null;
}
