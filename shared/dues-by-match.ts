import { formatRupees } from "./money/split";
import { matchLabel, type OpenDue } from "./record";

/**
 * Dues by match (owner, 11 Dec 2026): with more than one match being collected, the captain picks
 * a match on the Dues tab and sees who still owes, and who the team owes, for that match only; the
 * "Pay players back" card says which match(es) each pay-back is for. Shared with the app (0.5.3).
 */

/** What the team owes a player for one match (team_owed_back_by_match); no match = paid in advance. */
export interface OwedBack {
  player_id: string; match_id: string | null; opponent: string | null; match_date: string | null; owed_paise: number;
}

export interface CollectingMatch { match_id: string; label: string; match_date: string }

/** The matches still being collected (someone owes, or is owed), newest first. */
export function collectingMatches(open: OpenDue[], owed: OwedBack[]): CollectingMatch[] {
  const seen = new Map<string, CollectingMatch>();
  for (const d of open) seen.set(d.match_id, { match_id: d.match_id, label: matchLabel(d), match_date: d.match_date });
  for (const o of owed) {
    if (o.match_id && o.match_date && !seen.has(o.match_id)) {
      seen.set(o.match_id, { match_id: o.match_id, label: matchLabel({ opponent: o.opponent, match_date: o.match_date }), match_date: o.match_date });
    }
  }
  return [...seen.values()].sort((a, b) => b.match_date.localeCompare(a.match_date));
}

export type MatchDueRow =
  | { kind: "owes"; player_id: string; amount_paise: number; share_paise: number; review_paise: number }
  | { kind: "owed"; player_id: string; amount_paise: number };

/** One match's rows: who still owes for it (most first), then who the team owes for it. */
export function matchDueRows(matchId: string, open: OpenDue[], owed: OwedBack[]): MatchDueRow[] {
  const owes = open.filter((d) => d.match_id === matchId && d.left_paise > 0)
    .sort((a, b) => b.left_paise - a.left_paise)
    .map((d): MatchDueRow => ({ kind: "owes", player_id: d.player_id, amount_paise: d.left_paise, share_paise: d.amt, review_paise: d.review_paise }));
  const back = owed.filter((o) => o.match_id === matchId)
    .sort((a, b) => b.owed_paise - a.owed_paise)
    .map((o): MatchDueRow => ({ kind: "owed", player_id: o.player_id, amount_paise: o.owed_paise }));
  return [...owes, ...back];
}

/** "Not paid yet", "₹100 In Review", "Part paid (₹300 share)". */
export function owesLine(r: Extract<MatchDueRow, { kind: "owes" }>) {
  if (r.review_paise > 0) return `${formatRupees(r.review_paise)} In Review`;
  return r.amount_paise < r.share_paise ? `Part paid (${formatRupees(r.share_paise)} share)` : "Not paid yet";
}

/** One player's pay-back, split by match, oldest first: [{ label: "vs Lions, 4 Dec", amount }]. */
export function owedParts(owed: OwedBack[], playerId: string) {
  return owed.filter((o) => o.player_id === playerId && o.owed_paise > 0)
    .sort((a, b) => (a.match_date ?? "9999").localeCompare(b.match_date ?? "9999"))
    .map((o) => ({ label: o.match_id && o.match_date ? matchLabel({ opponent: o.opponent, match_date: o.match_date }) : "money paid in advance", amount_paise: o.owed_paise }));
}

/** "For vs Lions, 4 Dec", or "For vs Lions, 4 Dec (₹15) and vs Hawks, 28 Nov (₹10)". */
export function owedForText(parts: { label: string; amount_paise: number }[]) {
  if (!parts.length) return null;
  if (parts.length === 1) return `For ${parts[0].label}`;
  const each = parts.map((p) => `${p.label} (${formatRupees(p.amount_paise)})`);
  return `For ${each.slice(0, -1).join(", ")} and ${each[each.length - 1]}`;
}

interface ForMatch { opponent: string | null; match_date: string }

/**
 * Which match(es) each payment In Review is for (owner, 25 Dec 2026). The database only links a payment to matches once it's
 * approved; until then team_open_dues says how much is In Review per match, oldest match first, and the player's payments fill
 * those in the order he sent them. Money beyond what he owes (paid in advance) has no match.
 */
export function matchesInReview(open: OpenDue[], pending: { id: string; player_id: string; direction: string; amount_paise: number; paid_at: string }[]) {
  const left = open.filter((d) => d.review_paise > 0).sort((a, b) => a.ord - b.ord).map((d) => ({ d, paise: d.review_paise }));
  const out = new Map<string, ForMatch[]>();
  for (const p of [...pending].sort((a, b) => a.paid_at.localeCompare(b.paid_at))) {
    if (p.direction !== "in") continue;
    let rest = p.amount_paise;
    const matches: ForMatch[] = [];
    for (const l of left) {
      if (rest <= 0) break;
      if (l.d.player_id !== p.player_id || l.paise <= 0) continue;
      const take = Math.min(rest, l.paise);
      l.paise -= take;
      rest -= take;
      matches.push({ opponent: l.d.opponent, match_date: l.d.match_date });
    }
    out.set(p.id, matches);
  }
  return out;
}

/** On a payment to check: "Infosys match, 23 Dec", "Wipro match, 19 Dec and Infosys match, 23 Dec", "4 matches, latest …". */
export function reviewMatchesText(matches: ForMatch[]) {
  if (!matches.length) return null;
  const labels = [...matches].sort((a, b) => a.match_date.localeCompare(b.match_date)).map((m) => {
    const day = matchLabel(m).split(", ").pop();
    return m.opponent ? `${m.opponent} match, ${day}` : `Match on ${day}`;
  });
  if (labels.length > 3) return `${labels.length} matches, latest ${labels[labels.length - 1]}`;
  return labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

/** Payments → History (11 Dec 2026): "For vs Lions, 4 Dec", "For vs Lions, 4 Dec and vs Hawks, 5 Dec", "For 4 matches, latest vs …". */
export function forMatchesText(matches: { opponent: string | null; match_date: string }[]) {
  if (!matches.length) return null;
  const labels = [...matches].sort((a, b) => a.match_date.localeCompare(b.match_date)).map((m) => matchLabel(m));
  if (labels.length > 3) return `For ${labels.length} matches, latest ${labels[labels.length - 1]}`;
  return labels.length === 1 ? `For ${labels[0]}` : `For ${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}
