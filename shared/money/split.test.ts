import { describe, expect, it } from "vitest";
import { allocate, formatRupees, parseRupees, splitExpense, SplitError, type Adjustment } from "./split";

const players = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const sum = (shares: { amountPaise: number }[]) => shares.reduce((s, x) => s + x.amountPaise, 0);
const rupees = (r: number) => r * 100;

describe("splitExpense", () => {
  it("splits evenly among all participants", () => {
    const shares = splitExpense({ amountPaise: rupees(6000), participantIds: players(12), splitType: "all" });
    expect(shares).toHaveLength(12);
    expect(shares.every((s) => s.amountPaise === rupees(500))).toBe(true);
  });

  it("splits only among selected players (food example)", () => {
    const ate = players(9);
    const shares = splitExpense({
      amountPaise: rupees(1800),
      participantIds: players(12),
      splitType: "selected",
      selectedIds: ate,
    });
    expect(shares.map((s) => s.playerId)).toEqual(ate);
    expect(shares.every((s) => s.amountPaise === rupees(200))).toBe(true);
  });

  it("bills a single player", () => {
    const shares = splitExpense({
      amountPaise: rupees(60),
      participantIds: players(12),
      splitType: "single",
      selectedIds: ["p7"],
    });
    expect(shares).toEqual([{ playerId: "p7", amountPaise: rupees(60) }]);
  });

  it("shares the leftover rupees out, the absorber first, and always adds up to the bill", () => {
    const shares = splitExpense({
      amountPaise: rupees(1000),
      participantIds: players(7),
      splitType: "all",
      absorberPreference: ["p3"],
    });
    expect(sum(shares)).toBe(rupees(1000));
    // 1000 / 7 = 142.86 -> ₹142 each (rounded down), ₹6 left: the captain (p3), then p1, p2, p4, p5, p6.
    expect(shares.map((s) => s.amountPaise)).toEqual([143, 143, 143, 143, 143, 143, 142].map(rupees));
  });

  it("falls back to the next absorber when the treasurer did not share the expense", () => {
    const shares = splitExpense({
      amountPaise: rupees(100),
      participantIds: players(5),
      splitType: "selected",
      selectedIds: ["p1", "p2", "p4"],
      absorberPreference: ["p5", "p2"],
    });
    expect(sum(shares)).toBe(rupees(100));
    expect(shares.find((s) => s.playerId === "p2")!.amountPaise).toBe(3400);
  });

  it("handles paise in the bill", () => {
    const shares = splitExpense({ amountPaise: 123450, participantIds: players(4), splitType: "all" });
    expect(sum(shares)).toBe(123450);
  });

  it("always sums exactly for many random bills", () => {
    for (let i = 0; i < 2000; i++) {
      const n = 1 + (i % 22);
      const amount = 100 + ((i * 7919) % 5_000_000);
      expect(sum(splitExpense({ amountPaise: amount, participantIds: players(n), splitType: "all" }))).toBe(amount);
    }
  });

  it("ignores duplicate ids", () => {
    const shares = splitExpense({ amountPaise: rupees(300), participantIds: ["a", "a", "b", "c"], splitType: "all" });
    expect(shares).toHaveLength(3);
  });

  it("rejects bad input", () => {
    expect(() => splitExpense({ amountPaise: 0, participantIds: ["a"], splitType: "all" })).toThrow(SplitError);
    expect(() => splitExpense({ amountPaise: 10.5, participantIds: ["a"], splitType: "all" })).toThrow(SplitError);
    expect(() => splitExpense({ amountPaise: 100, participantIds: [], splitType: "all" })).toThrow(SplitError);
    expect(() =>
      splitExpense({ amountPaise: 100, participantIds: ["a"], splitType: "selected", selectedIds: ["zz"] }),
    ).toThrow(SplitError);
    expect(() =>
      splitExpense({ amountPaise: 100, participantIds: ["a", "b"], splitType: "single", selectedIds: ["a", "b"] }),
    ).toThrow(SplitError);
    expect(() =>
      splitExpense({ amountPaise: 100, participantIds: ["a"], splitType: "selected", selectedIds: [] }),
    ).toThrow(SplitError);
  });

  it("reproduces the full match example from the plan", () => {
    const all = players(12);
    const ate = players(9); // p10-p12 did not eat
    const shared = splitExpense({ amountPaise: rupees(7200), participantIds: all, splitType: "all" });
    const food = splitExpense({ amountPaise: rupees(1800), participantIds: all, splitType: "selected", selectedIds: ate });
    const drink = splitExpense({ amountPaise: rupees(60), participantIds: all, splitType: "single", selectedIds: ["p1"] });
    const totals = new Map<string, number>();
    for (const s of [...shared, ...food, ...drink]) totals.set(s.playerId, (totals.get(s.playerId) ?? 0) + s.amountPaise);
    expect(totals.get("p1")).toBe(rupees(860));
    expect(totals.get("p5")).toBe(rupees(800));
    expect(totals.get("p11")).toBe(rupees(600));
  });
});

describe("rupee helpers", () => {
  it("formats in Indian style", () => {
    expect(formatRupees(12345600)).toBe("₹1,23,456");
    expect(formatRupees(150)).toBe("₹1.50");
    expect(formatRupees(-60000)).toBe("-₹600");
  });

  it("parses user input", () => {
    expect(parseRupees("1,250")).toBe(125000);
    expect(parseRupees("₹ 99.5")).toBe(9950);
    expect(parseRupees("12.345")).toBeNull();
    expect(parseRupees("abc")).toBeNull();
  });
});

describe("leftover rupees are shared out, captain first (owner, 18 Dec 2026)", () => {
  const five = ["cap", "eight", "new", "one", "two"];

  it("₹56 among 5: everyone ₹11, the captain ₹12", () => {
    const shares = splitExpense({ amountPaise: rupees(56), participantIds: five, splitType: "all", absorberPreference: ["cap", "cap"] });
    expect(shares.map((s) => s.amountPaise)).toEqual([rupees(12), rupees(11), rupees(11), rupees(11), rupees(11)]);
  });

  it("₹56 with one player reduced to ₹10: ₹2 left, the captain and the next player ₹12", () => {
    const shares = splitExpense({
      amountPaise: rupees(56), participantIds: five, splitType: "all",
      adjustments: { eight: { type: "fixed", amountPaise: rupees(10) } }, absorberPreference: ["cap", "cap"],
    });
    expect(shares.map((s) => s.amountPaise)).toEqual([rupees(12), rupees(10), rupees(12), rupees(11), rupees(11)]);
  });

  it("goes to the person who paid when the captain isn't on a normal share", () => {
    const shares = splitExpense({
      amountPaise: rupees(56), participantIds: five, splitType: "selected", selectedIds: ["new", "one", "two"],
      absorberPreference: ["cap", "two"],
    });
    expect(shares.map((s) => s.amountPaise)).toEqual([rupees(19), rupees(18), rupees(19)]);
  });

  it("the absorber never pays less than anyone on a normal share", () => {
    for (let i = 0; i < 2000; i++) {
      const n = 1 + (i % 22);
      const amount = 100 + ((i * 7919) % 5_000_000);
      const shares = splitExpense({ amountPaise: amount, participantIds: players(n), splitType: "all", absorberPreference: ["p1"] });
      const cap = shares.find((s) => s.playerId === "p1")!.amountPaise;
      expect(shares.every((s) => s.amountPaise <= cap)).toBe(true);
      expect(cap - Math.min(...shares.map((s) => s.amountPaise))).toBeLessThan(200);
    }
  });

  it("₹109.99 among 11: captain ₹10.99, nine players ₹10, the last one ₹9", () => {
    const shares = splitExpense({ amountPaise: 10999, participantIds: players(11), splitType: "all", absorberPreference: ["p4"] });
    expect(shares.map((s) => s.amountPaise)).toEqual([1000, 1000, 1000, 1099, 1000, 1000, 1000, 1000, 1000, 1000, 900]);
  });

  it("₹2,199 among 22: everyone ₹100, the last one ₹99", () => {
    const shares = splitExpense({ amountPaise: rupees(2199), participantIds: players(22), splitType: "all", absorberPreference: ["p1"] });
    expect(shares.map((s) => s.amountPaise)).toEqual([...Array(21).fill(rupees(100)), rupees(99)]);
  });

  it("only paise left over: they go to the captain alone", () => {
    const shares = splitExpense({ amountPaise: 3050, participantIds: ["a", "cap", "b"], splitType: "all", absorberPreference: ["cap"] });
    expect(shares.map((s) => s.amountPaise)).toEqual([1000, 1050, 1000]);
  });

  it("nobody to prefer: the smallest id first, then list order", () => {
    const shares = splitExpense({ amountPaise: 1250, participantIds: ["z", "y", "a", "x", "w"], splitType: "all" });
    // ₹2 each, ₹2.50 left: "a" takes ₹1 and the 50 paise, "z" (top of the list) the other ₹1.
    expect(shares.map((s) => s.amountPaise)).toEqual([300, 200, 350, 200, 200]);
  });

  it("every rule holds on thousands of random bills with waivers and reductions", () => {
    let seed = 7;
    const rand = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    for (let i = 0; i < 5000; i++) {
      const ids = players(1 + rand(25));
      const amount = 1 + rand(i % 3 === 0 ? 3000 : 2_000_000);
      const sharers: { playerId: string; adjustment?: Adjustment }[] = ids.map((playerId, k) => {
        const r = k === 0 ? 9 : rand(10); // the first one always pays a normal share
        return r === 0 ? { playerId, adjustment: { type: "waived" } }
          : r === 1 ? { playerId, adjustment: { type: "fixed", amountPaise: rand(Math.floor(amount / 30) + 1) } } : { playerId };
      });
      const normal = sharers.filter((s) => !s.adjustment).map((s) => s.playerId);
      const cap = normal[rand(normal.length)];
      const out = new Map(allocate(amount, sharers, [cap]).map((s) => [s.playerId, s.amountPaise]));
      const paid = normal.map((id) => out.get(id)!);
      const left = amount - sharers.reduce((t, s) => t + (s.adjustment?.type === "fixed" ? s.adjustment.amountPaise : 0), 0);
      expect([...out.values()].reduce((a, b) => a + b, 0)).toBe(amount);
      for (const s of sharers) if (s.adjustment) expect(out.get(s.playerId)).toBe(s.adjustment.type === "fixed" ? s.adjustment.amountPaise : 0);
      expect(Math.max(...paid)).toBe(out.get(cap));
      expect(out.get(cap)! - Math.min(...paid)).toBeLessThanOrEqual(100 + (left % 100)); // ₹1, plus the paise
      const others = normal.filter((id) => id !== cap).map((id) => out.get(id)!);
      expect(others.every((v) => v % 100 === 0)).toBe(true);
      expect(others).toEqual([...others].sort((a, b) => b - a)); // the extra ₹1 goes down the list
    }
  });
});

describe("tiny bills", () => {
  it("never produces a negative share", () => {
    const shares = splitExpense({ amountPaise: 1000, participantIds: players(12), splitType: "all", absorberPreference: ["p1"] });
    expect(shares.every((s) => s.amountPaise >= 0)).toBe(true);
    expect(shares.reduce((s, x) => s + x.amountPaise, 0)).toBe(1000);
  });
});

describe("reduced and waived fees", () => {
  const eleven = players(11);

  it("waives 2 of 11 players and splits the bill among the other 9", () => {
    const shares = splitExpense({
      amountPaise: rupees(6600),
      participantIds: eleven,
      splitType: "all",
      adjustments: { p10: { type: "waived" }, p11: { type: "waived" } },
      absorberPreference: ["p2"],
    });
    expect(sum(shares)).toBe(rupees(6600));
    expect(shares.find((s) => s.playerId === "p10")!.amountPaise).toBe(0);
    expect(shares.find((s) => s.playerId === "p11")!.amountPaise).toBe(0);
    // 6600 / 9 = 733.33 -> ₹733 each, ₹3 left: ₹1 each to p2 (treasurer), p1 and p3.
    expect(shares.find((s) => s.playerId === "p2")!.amountPaise).toBe(rupees(734));
    expect(shares.slice(0, 9).map((s) => s.amountPaise)).toEqual([734, 734, 734, 733, 733, 733, 733, 733, 733].map(rupees));
  });

  it("reduces one player's fee and spreads the rest over the others", () => {
    const shares = splitExpense({
      amountPaise: rupees(6600),
      participantIds: eleven,
      splitType: "all",
      adjustments: { p5: { type: "fixed", amountPaise: rupees(300) } },
    });
    expect(shares.find((s) => s.playerId === "p5")!.amountPaise).toBe(rupees(300));
    expect(shares.filter((s) => s.playerId !== "p5").every((s) => s.amountPaise === rupees(630))).toBe(true);
    expect(sum(shares)).toBe(rupees(6600));
  });

  it("combines waivers and reductions", () => {
    const shares = splitExpense({
      amountPaise: rupees(6000),
      participantIds: players(12),
      splitType: "all",
      adjustments: { p1: { type: "waived" }, p2: { type: "fixed", amountPaise: rupees(200) } },
    });
    // 5800 over the other 10 = ₹580 each.
    expect(shares.find((s) => s.playerId === "p3")!.amountPaise).toBe(rupees(580));
    expect(sum(shares)).toBe(rupees(6000));
  });

  it("works with selected-player expenses", () => {
    const shares = splitExpense({
      amountPaise: rupees(900),
      participantIds: eleven,
      splitType: "selected",
      selectedIds: ["p1", "p2", "p3"],
      adjustments: { p3: { type: "waived" } },
    });
    expect(shares.map((s) => s.amountPaise)).toEqual([rupees(450), rupees(450), 0]);
  });

  it("never lets the rounding fall on a waived or reduced player", () => {
    const shares = splitExpense({
      amountPaise: rupees(1000),
      participantIds: players(4),
      splitType: "all",
      adjustments: { p1: { type: "waived" }, p2: { type: "fixed", amountPaise: rupees(100) } },
      absorberPreference: ["p1", "p2"],
    });
    expect(shares.find((s) => s.playerId === "p1")!.amountPaise).toBe(0);
    expect(shares.find((s) => s.playerId === "p2")!.amountPaise).toBe(rupees(100));
    expect(sum(shares)).toBe(rupees(1000));
  });

  it("rejects impossible adjustments", () => {
    expect(() =>
      splitExpense({ amountPaise: rupees(100), participantIds: ["a"], splitType: "single", selectedIds: ["a"], adjustments: { a: { type: "waived" } } }),
    ).toThrow(/rest of this bill/);
    expect(() =>
      splitExpense({ amountPaise: rupees(100), participantIds: ["a", "b"], splitType: "all", adjustments: { a: { type: "fixed", amountPaise: rupees(150) } } }),
    ).toThrow(/more than the bill/);
    expect(() =>
      splitExpense({ amountPaise: rupees(100), participantIds: ["a", "b"], splitType: "selected", selectedIds: ["a"], adjustments: { b: { type: "waived" } } }),
    ).toThrow(/sharing this expense/);
  });

  it("allows everyone waived except a fixed amount that covers the bill exactly", () => {
    const shares = splitExpense({
      amountPaise: rupees(500),
      participantIds: ["a", "b"],
      splitType: "all",
      adjustments: { a: { type: "waived" }, b: { type: "fixed", amountPaise: rupees(500) } },
    });
    expect(shares).toEqual([{ playerId: "a", amountPaise: 0 }, { playerId: "b", amountPaise: rupees(500) }]);
  });
});
