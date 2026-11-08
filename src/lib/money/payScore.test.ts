import { describe, expect, it } from "vitest";
import { computeBalances } from "./balance";
import { computePayGrade, CreditEvent, Due, gradeFor, pointsForDays, resolveDues } from "./payScore";

const DAY = 24 * 60 * 60 * 1000;
const start = new Date("2026-01-01T10:00:00Z");
const day = (n: number, hours = 0) => new Date(start.getTime() + n * DAY + hours * 3600 * 1000);

/** One due per week, ₹600 each, in team "t". */
function weeklyDues(count: number, team = "t"): Due[] {
  return Array.from({ length: count }, (_, i) => ({
    teamId: team,
    matchId: `${team}-m${i + 1}`,
    finalizedAt: day(i * 7),
    amountPaise: 60000,
  }));
}

describe("pointsForDays", () => {
  it("follows the agreed table", () => {
    expect([0, 1, 2, 3, 4, 7, 8, 14, 15, 30, 31].map(pointsForDays)).toEqual([
      1, 1, 0.85, 0.85, 0.65, 0.65, 0.35, 0.35, 0.1, 0.1, 0,
    ]);
  });
});

describe("gradeFor", () => {
  it("maps average points to letter grades", () => {
    expect([1, 0.8, 0.79, 0.6, 0.59, 0.4, 0.39, 0.2, 0.19, 0].map((p) => gradeFor(p, false))).toEqual([
      "A", "A", "B", "B", "C", "C", "D", "D", "E", "E",
    ]);
  });
  it("gives A+ only for never late", () => {
    expect(gradeFor(0.9, true)).toBe("A+");
  });
});

describe("resolveDues", () => {
  it("clears the oldest dues first", () => {
    const dues = weeklyDues(2);
    // One payment of ₹600 on day 9 clears only the first due (finalized day 0).
    const credits: CreditEvent[] = [{ teamId: "t", at: day(9), amountPaise: 60000 }];
    const resolved = resolveDues(dues, credits, day(20));
    const first = resolved.find((d) => d.matchId === "t-m1")!;
    const second = resolved.find((d) => d.matchId === "t-m2")!;
    expect(first.daysToPay).toBe(9);
    expect(second.paidAt).toBeNull();
    expect(second.daysToPay).toBe(13); // still unpaid, counted at current delay
  });

  it("treats an advance paid before the match as paid instantly", () => {
    const dues = weeklyDues(1);
    const credits: CreditEvent[] = [{ teamId: "t", at: day(-3), amountPaise: 200000 }];
    expect(resolveDues(dues, credits, day(5))[0].daysToPay).toBe(0);
  });

  it("counts upfront spends as credit", () => {
    // Player bought the balls (₹1,200) at the match; share is ₹600 -> already covered.
    const dues = weeklyDues(1);
    const credits: CreditEvent[] = [{ teamId: "t", at: day(0), amountPaise: 120000 }];
    expect(resolveDues(dues, credits, day(5))[0].daysToPay).toBe(0);
  });

  it("keeps teams separate", () => {
    const dues = [...weeklyDues(1, "a"), ...weeklyDues(1, "b")];
    const credits: CreditEvent[] = [{ teamId: "a", at: day(1), amountPaise: 999999 }];
    const resolved = resolveDues(dues, credits, day(10));
    expect(resolved.find((d) => d.teamId === "a")!.paidAt).not.toBeNull();
    expect(resolved.find((d) => d.teamId === "b")!.paidAt).toBeNull();
  });

  it("ignores ₹0 dues (e.g. a waived guest)", () => {
    const dues: Due[] = [{ teamId: "t", matchId: "m", finalizedAt: day(0), amountPaise: 0 }];
    expect(resolveDues(dues, [], day(40))).toHaveLength(0);
  });

  it("partial payments do not clear a due", () => {
    const dues = weeklyDues(1);
    const credits: CreditEvent[] = [
      { teamId: "t", at: day(1), amountPaise: 30000 },
      { teamId: "t", at: day(6), amountPaise: 30000 },
    ];
    expect(resolveDues(dues, credits, day(10))[0].daysToPay).toBe(6);
  });
});

describe("computePayGrade", () => {
  it("is unrated with no dues", () => {
    const result = computePayGrade([], [], day(40));
    expect(result).toMatchObject({ rated: false, grade: null, duesCount: 0 });
  });

  it("rates from the very first match", () => {
    const result = computePayGrade(weeklyDues(1), [{ teamId: "t", at: day(0, 2), amountPaise: 60000 }], day(10));
    expect(result).toMatchObject({ rated: true, grade: "A+", duesCount: 1 });
  });

  it("leaves a due out of the grade while its payment is In Review", () => {
    const dues = weeklyDues(2);
    const credits: CreditEvent[] = [
      { teamId: "t", at: day(0, 2), amountPaise: 60000 },
      // Second match: paid on day 8 (1 day after), not approved yet; it's now day 30.
      { teamId: "t", at: day(8), amountPaise: 60000, inReview: true },
    ];
    const pending = computePayGrade(dues, credits, day(30));
    expect(pending.resolved.map((d) => d.inReview)).toEqual([true, false]);
    expect(pending).toMatchObject({ grade: "A+", duesCount: 1 });
    // Approved: counts at the locked time (1 day), not day 30.
    const approved = computePayGrade(dues, credits.map((c) => ({ ...c, inReview: false })), day(30));
    expect(approved).toMatchObject({ grade: "A+", duesCount: 2, avgDaysToPay: 0.5 });
    // Not received: unpaid since day 7 (23 days late) plus one late mark.
    const rejected = computePayGrade(dues, credits.slice(0, 1), day(30), [day(29)]);
    expect(rejected.duesCount).toBe(2);
    expect(rejected.grade).toBe("D"); // (late mark 0 + unpaid 0.1 + first match 1 x 0.81) / 2.81
  });

  it("makes a fake UTR cost more than paying late", () => {
    const dues = weeklyDues(6);
    const onTime = dues.map((d) => ({ teamId: "t", at: new Date(d.finalizedAt.getTime() + 3600_000), amountPaise: 60000 }));
    const honest = computePayGrade(dues, onTime, day(50));
    const faked = computePayGrade(dues, onTime, day(50), [day(36)]);
    expect(honest.grade).toBe("A+");
    expect(faked.grade).not.toBe("A+");
    expect(faked.points!).toBeLessThan(honest.points!);
  });

  it("gives A+ to someone who always pays the same day", () => {
    const dues = weeklyDues(6);
    const credits = dues.map((d) => ({ teamId: "t", at: new Date(d.finalizedAt.getTime() + 3600_000), amountPaise: 60000 }));
    const result = computePayGrade(dues, credits, day(50));
    expect(result).toMatchObject({ rated: true, grade: "A+", points: 100, onTimePct: 100, avgDaysToPay: 0 });
  });

  it("gives E to someone who never pays", () => {
    const result = computePayGrade(weeklyDues(6), [], day(200));
    expect(result).toMatchObject({ rated: true, grade: "E", points: 0, onTimePct: 0, avgDaysToPay: null });
  });

  it("weights recent matches more, so players can recover", () => {
    // 5 old late payments (20 days late), then 5 recent same-day payments.
    const dues = weeklyDues(10).map((d, i) => ({ ...d, finalizedAt: day(i * 40) }));
    const credits = dues.map((d, i) => ({
      teamId: "t",
      at: new Date(d.finalizedAt.getTime() + (i < 5 ? 20 : 0) * DAY + 1000),
      amountPaise: 60000,
    }));
    const improving = computePayGrade(dues, credits, day(500));
    // Mirror image: good first, late recently.
    const worsening = computePayGrade(
      dues,
      dues.map((d, i) => ({
        teamId: "t",
        at: new Date(d.finalizedAt.getTime() + (i >= 5 ? 20 : 0) * DAY + 1000),
        amountPaise: 60000,
      })),
      day(500),
    );
    expect(improving.points!).toBeGreaterThan(worsening.points!);
  });

  it("drops while a payment is pending, and recovers once paid", () => {
    const dues = weeklyDues(6);
    const paidFirstFive = dues.slice(0, 5).map((d) => ({ teamId: "t", at: d.finalizedAt, amountPaise: 60000 }));
    const lastFinalized = dues[5].finalizedAt.getTime();
    const pending = computePayGrade(dues, paidFirstFive, new Date(lastFinalized + 20 * DAY));
    const settled = computePayGrade(
      dues,
      [...paidFirstFive, { teamId: "t", at: new Date(lastFinalized + DAY), amountPaise: 60000 }],
      new Date(lastFinalized + 20 * DAY),
    );
    expect(pending.points!).toBeLessThan(settled.points!);
    expect(settled.grade).toBe("A+");
    expect(pending.grade).not.toBe("A+");
  });

  it("only uses the last 20 dues", () => {
    // 10 old dues in another team, each paid 60 days late...
    const old = weeklyDues(10, "old");
    const oldCredits = old.map((d) => ({ teamId: "old", at: new Date(d.finalizedAt.getTime() + 60 * DAY), amountPaise: 60000 }));
    // ...then 20 newer dues, all paid the same day.
    const recent = weeklyDues(20, "t").map((d) => ({ ...d, finalizedAt: new Date(d.finalizedAt.getTime() + 100 * DAY) }));
    const recentCredits = recent.map((d) => ({ teamId: "t", at: d.finalizedAt, amountPaise: 60000 }));
    const result = computePayGrade([...old, ...recent], [...oldCredits, ...recentCredits], day(400));
    expect(result.duesCount).toBe(30);
    expect(result.points).toBe(100);
    // Old late payments have dropped out of the window, so A+ again.
    expect(result.grade).toBe("A+");
  });

  it("keeps counting an old unpaid due after 20 newer matches elsewhere", () => {
    // Left team A owing ₹600, then played and paid on time 25 times for team B.
    const owed: Due = { teamId: "a", matchId: "a-m1", finalizedAt: day(0), amountPaise: 60000 };
    const elsewhere = weeklyDues(25, "b").map((d) => ({ ...d, finalizedAt: new Date(d.finalizedAt.getTime() + 7 * DAY) }));
    const paidElsewhere = elsewhere.map((d) => ({ teamId: "b", at: d.finalizedAt, amountPaise: 60000 }));
    const now = day(400);

    const withDebt = computePayGrade([owed, ...elsewhere], paidElsewhere, now);
    expect(withDebt.resolved.findIndex((d) => d.matchId === "a-m1")).toBeGreaterThanOrEqual(20);
    expect(withDebt.grade).not.toBe("A+");
    expect(withDebt.points!).toBeLessThan(100);

    // Once he pays team A, the old due drops out of the window and he's back to 900.
    const settled = computePayGrade([owed, ...elsewhere], [...paidElsewhere, { teamId: "a", at: day(399), amountPaise: 60000 }], now);
    expect(settled.grade).toBe("A+");
  });

  it("weighs an unpaid due fully even inside the window", () => {
    const dues = weeklyDues(6);
    // An unpaid due in another team, older than six on-time dues in team "t".
    const open: Due = { teamId: "x", matchId: "x-m1", finalizedAt: day(-7), amountPaise: 60000 };
    const credits = dues.map((d) => ({ teamId: "t", at: d.finalizedAt, amountPaise: 60000 }));
    const result = computePayGrade([open, ...dues], credits, day(60));
    // 6 perfect dues (weights 1 .. 0.59) + 1 unpaid at weight 1 with 0 points.
    const w = [0, 1, 2, 3, 4, 5].reduce((s, i) => s + 0.9 ** i, 0);
    expect(result.points).toBe(Math.round((100 * w) / (w + 1)));
  });

  it("applies money to the oldest unpaid due first", () => {
    // Skipped match 1, paid match 2 on time: the payment clears match 1 (late),
    // and match 2 stays open.
    const dues = weeklyDues(2);
    const resolved = resolveDues(dues, [{ teamId: "t", at: day(7), amountPaise: 60000 }], day(30));
    expect(resolved.find((d) => d.matchId === "t-m1")!.daysToPay).toBe(7);
    expect(resolved.find((d) => d.matchId === "t-m2")!.paidAt).toBeNull();
  });
});

describe("grade examples", () => {
  const paidAfter = (days: number[]) => {
    const dues = weeklyDues(days.length);
    return computePayGrade(
      dues,
      dues.map((d, i) => ({ teamId: "t", at: new Date(d.finalizedAt.getTime() + days[i] * DAY + 1000), amountPaise: 60000 })),
      day(400),
    );
  };
  it("one payment 5 days late costs A+ but stays A or B", () => {
    const r = paidAfter([0, 0, 0, 0, 5, 0]);
    expect(["A", "B"]).toContain(r.grade);
  });
  it("paying within 2-3 days every time is A", () => {
    expect(paidAfter([2, 3, 2, 3, 2]).grade).toBe("A+");
    expect(paidAfter([2, 3, 2, 3, 4]).grade).toBe("A");
  });
  it("paying after about a week is B or C", () => {
    expect(["B", "C"]).toContain(paidAfter([6, 7, 6, 7, 6]).grade);
  });
  it("paying after two weeks is D", () => {
    expect(paidAfter([10, 12, 14, 10, 12]).grade).toBe("D");
  });
});

describe("computeBalances", () => {
  it("nets shares, upfront spends, payments and reimbursements", () => {
    const balances = computeBalances(
      [
        { playerId: "amit", amountPaise: 60000 },
        { playerId: "vikram", amountPaise: 60000 },
      ],
      [{ paidBy: "vikram", amountPaise: 120000 }],
      [
        { playerId: "amit", amountPaise: 40000, direction: "in", status: "confirmed" },
        { playerId: "amit", amountPaise: 20000, direction: "in", status: "claimed" },
        { playerId: "vikram", amountPaise: 30000, direction: "out", status: "confirmed" },
      ],
    );
    expect(balances.get("amit")).toMatchObject({ balancePaise: 20000, pendingClaimsPaise: 20000 });
    // Vikram: owes 600, spent 1200, got 300 back -> team still owes him ₹300.
    expect(balances.get("vikram")!.balancePaise).toBe(-30000);
  });

  it("clears a written-off balance without counting it as paid", () => {
    const balances = computeBalances(
      [{ playerId: "a", amountPaise: 50000 }],
      [],
      [{ playerId: "a", amountPaise: 50000, direction: "in", status: "confirmed", method: "write_off" }],
    );
    expect(balances.get("a")).toMatchObject({ balancePaise: 0, writtenOffPaise: 50000, paidInPaise: 0 });
  });

  it("ignores rejected payments", () => {
    const balances = computeBalances(
      [{ playerId: "a", amountPaise: 1000 }],
      [],
      [{ playerId: "a", amountPaise: 1000, direction: "in", status: "rejected" }],
    );
    expect(balances.get("a")!.balancePaise).toBe(1000);
  });
});
