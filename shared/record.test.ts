import { describe, expect, it } from "vitest";
import { matchLabel, openMatches, openMatchLabel, recordCheckText, whereItGoes, type OpenDue } from "./record";

const due = (o: Partial<OpenDue>): OpenDue => ({
  player_id: "p1", match_id: "m1", opponent: "Royal Strikers", match_date: "2026-12-04", ord: 1, amt: 30000, left_paise: 30000, review_paise: 0, ...o,
});

describe("recording a payment (T2, T3)", () => {
  it("labels matches and clears the oldest first", () => {
    expect(matchLabel({ opponent: null, match_date: "2026-11-28" })).toBe("vs TBD, 28 Nov");
    const dues = [due({ match_id: "new", ord: 2, match_date: "2026-12-04" }), due({ match_id: "old", ord: 1, match_date: "2026-11-28", left_paise: 10000 })];
    const g = whereItGoes(dues, 25000);
    expect(g.parts.map((p) => [p.due.match_id, p.take])).toEqual([["old", 10000], ["new", 15000]]);
    expect(g.extra).toBe(0);
  });

  it("lists open matches in the database's order with what's left and how many players", () => {
    const list = openMatches([due({ match_id: "a" }), due({ match_id: "a", player_id: "p2", left_paise: 10000 }), due({ match_id: "b", match_date: "2026-11-28" })]);
    expect(list.map(openMatchLabel)).toEqual(["vs Royal Strikers, 4 Dec · ₹400 left (2 players)", "vs Royal Strikers, 28 Nov · ₹300 left (1 player)"]);
  });

  it("writes the check out, with where it counts and the warnings", () => {
    const dues = [due({ match_id: "new", ord: 2, match_date: "2026-12-04", opponent: "ABC XI" }), due({ match_id: "old", ord: 1, match_date: "2026-11-28", left_paise: 10000 })];
    const t = recordCheckText({ direction: "in", amount: 30000, who: "Rahul Sharma", upi: true, hasProof: true, inReview: [30000], dues, forMatch: "new" });
    expect(t.summary).toBe("₹300 from Rahul Sharma, paid by UPI, screenshot added.");
    expect(t.countsFor).toBe("Counts for: vs Royal Strikers, 28 Nov (₹100), vs ABC XI, 4 Dec (₹200).");
    expect(t.warning).toBe("Rahul also owes for older matches, so this clears vs Royal Strikers, 28 Nov first. vs ABC XI, 4 Dec will still show ₹100 left. "
      + "Rahul already submitted ₹300 that's waiting for approval. If it's the same money, go back and approve that one instead.");
    const cash = recordCheckText({ direction: "in", amount: 50000, who: "Rahul Sharma", upi: false, hasProof: false, dues: [due({})] });
    expect(cash.summary).toBe("₹500 from Rahul Sharma, paid by cash.");
    expect(cash.countsFor).toBe("Counts for: vs Royal Strikers, 4 Dec (₹300), and ₹200 more than Rahul owes, kept as credit for his next matches.");
    expect(cash.warning).toBeNull();
    const back = recordCheckText({ direction: "out", amount: 20000, who: "Dev Patel", upi: true, hasProof: false });
    expect(back.summary).toBe("₹200 paid back to Dev Patel by UPI, no screenshot.");
    const sent = recordCheckText({ direction: "out", amount: 20000, who: "Dev Patel", upi: true, hasProof: true, forText: "For vs Lions, 4 Dec" });
    expect(sent.summary).toBe("₹200 paid back to Dev Patel by UPI, screenshot added (it goes to Dev on WhatsApp).");
    expect(sent.countsFor).toBe("For vs Lions, 4 Dec.");
    expect(back.question).toBe("It's saved straight away. Are the player, amount and method right?");
  });
});
