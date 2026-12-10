import { describe, expect, it } from "vitest";
import { formatRupees, parseRupees, splitExpense, SplitError } from "./split";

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

  it("gives the rounding difference to the treasurer and always adds up to the bill", () => {
    const shares = splitExpense({
      amountPaise: rupees(1000),
      participantIds: players(7),
      splitType: "all",
      absorberPreference: ["p3"],
    });
    expect(sum(shares)).toBe(rupees(1000));
    // 1000 / 7 = 142.86 -> ₹142 each (rounded down); the captain (p3) takes the ₹6 left: ₹148.
    expect(shares.find((s) => s.playerId === "p3")!.amountPaise).toBe(rupees(148));
    expect(shares.filter((s) => s.playerId !== "p3").every((s) => s.amountPaise === rupees(142))).toBe(true);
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

describe("rounding goes to the captain (owner, 10 Dec 2026)", () => {
  const five = ["cap", "eight", "new", "one", "two"];

  it("₹56 among 5: everyone ₹11, the captain ₹12", () => {
    const shares = splitExpense({ amountPaise: rupees(56), participantIds: five, splitType: "all", absorberPreference: ["cap", "cap"] });
    expect(shares.map((s) => s.amountPaise)).toEqual([rupees(12), rupees(11), rupees(11), rupees(11), rupees(11)]);
  });

  it("₹56 with one player reduced to ₹10: the others ₹11, the captain ₹13 (not ₹10)", () => {
    const shares = splitExpense({
      amountPaise: rupees(56), participantIds: five, splitType: "all",
      adjustments: { eight: { type: "fixed", amountPaise: rupees(10) } }, absorberPreference: ["cap", "cap"],
    });
    expect(shares.map((s) => s.amountPaise)).toEqual([rupees(13), rupees(10), rupees(11), rupees(11), rupees(11)]);
  });

  it("goes to the person who paid when the captain isn't on a normal share", () => {
    const shares = splitExpense({
      amountPaise: rupees(56), participantIds: five, splitType: "selected", selectedIds: ["new", "one", "two"],
      absorberPreference: ["cap", "two"],
    });
    expect(shares.map((s) => s.amountPaise)).toEqual([rupees(18), rupees(18), rupees(20)]);
  });

  it("the absorber never pays less than anyone on a normal share", () => {
    for (let i = 0; i < 2000; i++) {
      const n = 1 + (i % 22);
      const amount = 100 + ((i * 7919) % 5_000_000);
      const shares = splitExpense({ amountPaise: amount, participantIds: players(n), splitType: "all", absorberPreference: ["p1"] });
      const cap = shares.find((s) => s.playerId === "p1")!.amountPaise;
      expect(shares.every((s) => s.amountPaise <= cap)).toBe(true);
      expect(cap - Math.min(...shares.map((s) => s.amountPaise))).toBeLessThan(n * 100);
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
    // 6600 / 9 = 733.33 -> ₹733 each, treasurer (p2) takes the extra ₹3.
    expect(shares.find((s) => s.playerId === "p2")!.amountPaise).toBe(rupees(736));
    expect(shares.filter((s) => !["p2", "p10", "p11"].includes(s.playerId)).every((s) => s.amountPaise === rupees(733))).toBe(true);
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
