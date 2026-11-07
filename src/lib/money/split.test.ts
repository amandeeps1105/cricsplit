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
    // 1000 / 7 = 142.86 -> ₹143 each; 7 x 143 = 1001, so treasurer pays ₹1 less.
    expect(shares.find((s) => s.playerId === "p3")!.amountPaise).toBe(rupees(142));
    expect(shares.filter((s) => s.playerId !== "p3").every((s) => s.amountPaise === rupees(143))).toBe(true);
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

describe("tiny bills", () => {
  it("never produces a negative share", () => {
    const shares = splitExpense({ amountPaise: 1000, participantIds: players(12), splitType: "all", absorberPreference: ["p1"] });
    expect(shares.every((s) => s.amountPaise >= 0)).toBe(true);
    expect(shares.reduce((s, x) => s + x.amountPaise, 0)).toBe(1000);
  });
});
