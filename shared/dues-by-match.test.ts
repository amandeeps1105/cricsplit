import { describe, expect, it } from "vitest";
import { collectingMatches, forMatchesText, matchesInReview, reviewMatchesText, matchDueRows, owedForText, owedParts, owesLine, type OwedBack } from "./dues-by-match";
import type { OpenDue } from "./record";

const due = (player_id: string, match_id: string, match_date: string, amt: number, left: number, review = 0): OpenDue =>
  ({ player_id, match_id, opponent: match_id.toUpperCase(), match_date, ord: 1, amt, left_paise: left, review_paise: review });
const open = [due("p1", "m1", "2026-11-28", 2900, 2900), due("p1", "m2", "2026-12-11", 1000, 1000), due("p2", "m2", "2026-12-11", 1000, 400, 300)];
const owed: OwedBack[] = [
  { player_id: "p8", match_id: "m1", opponent: "M1", match_date: "2026-11-28", owed_paise: 1500 },
  { player_id: "p8", match_id: "m3", opponent: null, match_date: "2026-12-04", owed_paise: 1000 },
  { player_id: "p9", match_id: null, opponent: null, match_date: null, owed_paise: 500 },
];

describe("dues by match", () => {
  it("lists the matches being collected, newest first", () => {
    expect(collectingMatches(open, owed).map((m) => m.label)).toEqual(["vs M2, 11 Dec", "vs TBD, 4 Dec", "vs M1, 28 Nov"]);
  });
  it("one match: who owes for it, then who the team owes for it", () => {
    expect(matchDueRows("m1", open, owed)).toEqual([
      { kind: "owes", player_id: "p1", amount_paise: 2900, share_paise: 2900, review_paise: 0 },
      { kind: "owed", player_id: "p8", amount_paise: 1500 },
    ]);
    expect(matchDueRows("m2", open, owed).map((r) => r.player_id)).toEqual(["p1", "p2"]);
  });
  it("says how each one stands", () => {
    const [a, b] = matchDueRows("m2", open, owed) as Extract<ReturnType<typeof matchDueRows>[number], { kind: "owes" }>[];
    expect(owesLine(a)).toBe("Not paid yet");
    expect(owesLine(b)).toBe("₹3 In Review");
    expect(owesLine({ ...b, review_paise: 0 })).toBe("Part paid (₹10 share)");
  });
  it("a pay-back split by match, oldest first", () => {
    expect(owedForText(owedParts(owed, "p8"))).toBe("For vs M1, 28 Nov (₹15) and vs TBD, 4 Dec (₹10)");
    expect(owedForText(owedParts(owed, "p9"))).toBe("For money paid in advance");
    expect(owedForText(owedParts([owed[0]], "p8"))).toBe("For vs M1, 28 Nov");
    expect(owedForText([])).toBeNull();
  });
});

describe("forMatchesText", () => {
  it("names the match(es) a payment was for", () => {
    expect(forMatchesText([])).toBeNull();
    expect(forMatchesText([{ opponent: "Wipro", match_date: "2026-12-11" }])).toBe("For vs Wipro, 11 Dec");
    expect(forMatchesText([{ opponent: "B", match_date: "2026-12-05" }, { opponent: "A", match_date: "2026-12-04" }])).toBe("For vs A, 4 Dec and vs B, 5 Dec");
    expect(forMatchesText(["1", "2", "3", "4"].map((d) => ({ opponent: "X" + d, match_date: `2026-12-0${d}` })))).toBe("For 4 matches, latest vs X4, 4 Dec");
  });
});

describe("matchesInReview", () => {
  const due = (player_id: string, ord: number, opponent: string | null, match_date: string, review_paise: number) =>
    ({ player_id, match_id: `${player_id}${ord}`, opponent, match_date, ord, amt: 50000, left_paise: 50000, review_paise });
  const pay = (id: string, player_id: string, amount_paise: number, paid_at: string, direction = "in") => ({ id, player_id, amount_paise, paid_at, direction });
  const text = (m: ReturnType<typeof matchesInReview>, id: string) => reviewMatchesText(m.get(id) ?? []);

  it("one payment for one match, whatever order the dues come in", () => {
    const m = matchesInReview([due("b", 1, "Wipro", "2026-12-19", 0), due("a", 1, "Infosys", "2026-12-23", 50000)], [pay("x", "a", 50000, "2026-12-24T10:00:00Z")]);
    expect(text(m, "x")).toBe("Infosys match, 23 Dec");
  });
  it("two payments fill the oldest match first, in the order they were sent", () => {
    const open = [due("a", 2, "Infosys", "2026-12-23", 30000), due("a", 1, "Wipro", "2026-12-19", 50000)];
    const m = matchesInReview(open, [pay("late", "a", 30000, "2026-12-25T10:00:00Z"), pay("early", "a", 50000, "2026-12-24T10:00:00Z")]);
    expect(text(m, "early")).toBe("Wipro match, 19 Dec");
    expect(text(m, "late")).toBe("Infosys match, 23 Dec");
    const one = matchesInReview(open, [pay("both", "a", 80000, "2026-12-24T10:00:00Z")]);
    expect(text(one, "both")).toBe("Wipro match, 19 Dec and Infosys match, 23 Dec");
  });
  it("money paid in advance, or paid back, has no match; a match without an opponent goes by its day", () => {
    const m = matchesInReview([due("a", 1, null, "2026-12-19", 10000)], [pay("x", "a", 10000, "2026-12-24T10:00:00Z"), pay("adv", "a", 5000, "2026-12-25T10:00:00Z"), pay("out", "a", 5000, "2026-12-23T10:00:00Z", "out")]);
    expect(text(m, "x")).toBe("Match on 19 Dec");
    expect(text(m, "adv")).toBeNull();
    expect(text(m, "out")).toBeNull();
  });
});
