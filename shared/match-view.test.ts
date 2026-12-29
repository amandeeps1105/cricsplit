import { describe, expect, it } from "vitest";
import { fullDays, joinDays, matchView, padPress, perHead, whoOwes, type MatchExpense, type MatchShare, type PayDetail } from "./match-view";

const parts = ["a", "b", "c"].map((id) => ({ player_id: id, waived: id === "c", waive_reason: id === "c" ? "MOM" : null }));
const expenses: MatchExpense[] = [
  { id: "e1", amount_paise: 300000, category: "ground", description: null, paid_by: "a", split_type: "all" },
  { id: "e2", amount_paise: 40000, category: "food", description: "Lunch", paid_by: "b", split_type: "selected" },
  { id: "e3", amount_paise: 5000, category: "other", description: null, paid_by: "a", split_type: "single" },
  { id: "x", amount_paise: 99900, category: "balls", description: null, paid_by: "a", split_type: "all", adjustment_id: "adj" },
];
const shares: MatchShare[] = [
  { expense_id: "e1", player_id: "a", amount_paise: 150000, adjustment: "none" },
  { expense_id: "e1", player_id: "b", amount_paise: 150000, adjustment: "none" },
  { expense_id: "e1", player_id: "c", amount_paise: 0, adjustment: "waived" },
  { expense_id: "e2", player_id: "b", amount_paise: 40000, adjustment: "fixed", fixed_paise: 40000 },
  { expense_id: "e3", player_id: "b", amount_paise: 5000, adjustment: "none" },
];

describe("matchView", () => {
  const v = matchView({ expenses, shares, participants: parts, me: "b" });

  it("totals the match's own costs, not adjustments", () => {
    expect(v.total).toBe(345000);
    expect(v.costs.map((e) => e.id)).toEqual(["e1", "e2", "e3"]);
    expect(v.byCategory).toEqual([["ground", 300000], ["food", 40000], ["other", 5000]]);
  });

  it("adds up each player's share and spots reduced fees", () => {
    expect(v.perPlayer.get("b")).toBe(195000);
    expect(v.myShare).toBe(195000);
    expect(v.reduced.has("b")).toBe(true);
    expect(v.paying).toBe(2);
  });

  it("explains my share line by line", () => {
    expect(v.myLines.map((l) => [l.id, l.how])).toEqual([["e1", "Shared among 2 of 3"], ["e2", "fixed amount"], ["e3", "just you"]]);
  });

  it("labels each split", () => {
    const name = (id: string) => ({ b: "Rahul" })[id as "b"] ?? "?";
    expect(v.splitLabel(expenses[0], name)).toBe("Shared among 2 of 3");
    expect(v.splitLabel(expenses[1], name)).toBe("Shared among 1 of 3");
    expect(v.splitLabel(expenses[2], name)).toBe("Rahul only");
  });

  it("has no lines for someone who didn't play", () => {
    expect(matchView({ expenses, shares, participants: parts, me: "z" }).myLines).toEqual([]);
  });
});

describe("the amount keypad", () => {
  it("types rupees and up to two paise digits", () => {
    let v = "";
    for (const k of ["0", "1", "2", ".", "5", "0", "9"]) v = padPress(v, k);
    expect(v).toBe("12.50");
    expect(padPress("", ".")).toBe("0.");
    expect(padPress("12.5", ".")).toBe("12.5");
    expect(padPress("999999", "1")).toBe("999999");
    expect(padPress("12", "back")).toBe("1");
  });

  it("shows ₹ each only when everyone paying pays the same rupee", () => {
    expect(perHead(new Map([["a", 40900], ["b", 40901], ["c", 0]]))).toBe(40900);
    expect(perHead(new Map([["a", 40000], ["b", 60000]]))).toBeNull();
    expect(perHead(new Map([["a", 40000]]))).toBeNull();
  });
});

describe("who owes what", () => {
  const ps = ["Player 10", "Player 2", "Cap", "Player 3", "Player 4"].map((n) => ({ player_id: n, waived: false, waive_reason: null }));
  const ex: MatchExpense[] = [
    { id: "g", amount_paise: 250000, category: "ground", description: null, paid_by: "Cap", split_type: "all" },
    { id: "adjx", amount_paise: 25000, category: "balls", description: null, paid_by: "Cap", split_type: "all", adjustment_id: "A1" },
  ];
  const sh: MatchShare[] = [
    ...["Player 10", "Player 2", "Cap", "Player 3"].map((p) => ({ expense_id: "g", player_id: p, amount_paise: 51000, adjustment: "none" as const })),
    { expense_id: "g", player_id: "Player 4", amount_paise: 46000, adjustment: "fixed", fixed_paise: 46000, adjustment_reason: "student" },
    { expense_id: "adjx", player_id: "Player 2", amount_paise: 5000, adjustment: "none" },
  ];
  const det: PayDetail[] = [
    { player_id: "Cap", status: "collector", amt: 51000, paid: 51000, paid_dates: null, methods: null, review_since: null },
    { player_id: "Player 10", status: "paid", amt: 51000, paid: 51000, paid_dates: ["2026-11-12", "2026-11-18"], methods: ["gpay", "cash"], review_since: null },
    { player_id: "Player 2", status: "part", amt: 56000, paid: 30000, paid_dates: ["2026-11-12"], methods: null, review_since: null },
    { player_id: "Player 3", status: "review", amt: 51000, paid: 0, paid_dates: null, methods: null, review_since: "2026-11-14T10:00:00+05:30" },
    { player_id: "Player 4", status: "unpaid", amt: 46000, paid: 0, paid_dates: null, methods: null, review_since: null },
  ];
  const rows = whoOwes({ participants: ps, expenses: ex, shares: sh, details: det, adjustmentDates: new Map([["A1", "2026-11-09T10:00:00+05:30"]]),
    name: (id) => id, me: "Cap", appLabel: (a) => (a === "gpay" ? "Google Pay" : undefined) });
  const row = (id: string) => rows.find((r) => r.player_id === id)!;
  it("puts the collector first, then who still owes, with names in natural order", () => {
    expect(rows.map((r) => r.name)).toEqual(["Cap", "Player 4", "Player 2", "Player 3", "Player 10"]);
  });
  it("says when and how each paid", () => {
    expect(row("Player 10").paidText).toBe("12 & 18 November, 2026 | Google Pay, Cash");
    expect(row("Player 2").paidText).toBe("Paid 12 November, 2026");
    expect(row("Player 2").partText).toBe("₹300 of ₹560 paid | ₹260 left");
    expect(row("Player 3").reviewText).toBe("In Review since 14 Nov");
  });
  it("writes paid dates in full, across months and years", () => {
    expect(fullDays(["2026-12-08"])).toBe("8 December, 2026");
    expect(fullDays(["2026-11-30", "2026-12-02"])).toBe("30 November & 2 December, 2026");
    expect(fullDays(["2026-12-31", "2027-01-02"])).toBe("31 December, 2026 & 2 January, 2027");
  });
  it("shows reduced fees, extra costs, upfront costs and what the collector collected", () => {
    expect(row("Player 4").notes).toEqual([{ text: "Reduced ₹40 (Ground Fee): student", gold: false }]);
    expect(row("Player 2").extras).toEqual(["+₹50 Balls (9 Nov)"]);
    expect(row("Cap").upfrontText).toBe("Paid ₹2,500 upfront (Ground Fee)");
    expect(row("Cap").collectedText).toBe("Collected ₹810 so far");
  });
  it("joins dates across months", () => {
    expect(joinDays(["2026-11-30", "2026-12-02"])).toBe("30 Nov & 2 Dec");
    expect(joinDays(["2026-11-12", "2026-11-15", "2026-11-18"])).toBe("12, 15 & 18 Nov");
  });
});

describe("waiver lines", () => {
  const ps = [
    { player_id: "A", waived: true, waive_reason: "Birthday" },
    { player_id: "B", waived: true, waive_reason: null },
    { player_id: "C", waived: false, waive_reason: null, unwaive_reason: "Waived by mistake", unwaived_at: "2026-12-06T10:00:00Z" },
    { player_id: "D", waived: false, waive_reason: null, unwaive_reason: null, unwaived_at: "2026-12-06T10:00:00Z" },
    { player_id: "E", waived: false, waive_reason: null },
    { player_id: "F", waived: false, waive_reason: null },
  ];
  const ex: MatchExpense[] = [
    { id: "g", amount_paise: 200000, category: "ground", description: null, paid_by: "F", split_type: "all" },
    { id: "b", amount_paise: 30000, category: "balls", description: "New balls", paid_by: "F", split_type: "all" },
  ];
  const sh: MatchShare[] = [
    { expense_id: "g", player_id: "C", amount_paise: 75000, adjustment: "none" },
    { expense_id: "g", player_id: "D", amount_paise: 75000, adjustment: "none" },
    { expense_id: "g", player_id: "E", amount_paise: 0, adjustment: "waived", adjustment_reason: "Injured" },
    { expense_id: "g", player_id: "F", amount_paise: 50000, adjustment: "fixed", fixed_paise: 50000, adjustment_reason: "Student / not earning" },
    { expense_id: "b", player_id: "E", amount_paise: 0, adjustment: "waived" },
    { expense_id: "b", player_id: "F", amount_paise: 30000, adjustment: "none" },
  ];
  const rows = whoOwes({ participants: ps, expenses: ex, shares: sh, details: [], adjustmentDates: new Map(), name: (id) => id, me: null, appLabel: () => undefined });
  const notes = (id: string) => rows.find((r) => r.player_id === id)!.notes.map((n) => n.text);
  it("shows the whole-match waiver with its reason, or just Waived for old ones", () => {
    expect(rows.find((r) => r.player_id === "A")!.notes).toEqual([{ text: "Waived: Birthday", gold: true }]);
    expect(notes("B")).toEqual(["Waived"]);
  });
  it("shows a removed waiver, with or without a reason", () => {
    expect(notes("C")).toEqual(["Waiver removed: Waived by mistake"]);
    expect(notes("D")).toEqual(["Waiver removed"]);
  });
  it("shows per-cost waivers and reductions with the cost's category", () => {
    expect(notes("E")).toEqual(["Waived (Ground Fee): Injured", "Waived (Balls)"]);
    expect(notes("F")).toEqual(["Reduced ₹166.67 (Ground Fee): Student / not earning"]);
  });
});

describe("amount card and ÷ N with waivers", () => {
  const ps = ["A", "B", "C", "D"].map((id) => ({ player_id: id, waived: id === "D", waive_reason: id === "D" ? "Birthday" : null }));
  const ex: MatchExpense[] = [{ id: "g", amount_paise: 100000, category: "ground", description: null, paid_by: "A", split_type: "all" }];
  const sh: MatchShare[] = [
    { expense_id: "g", player_id: "A", amount_paise: 45000, adjustment: "none" },
    { expense_id: "g", player_id: "B", amount_paise: 45000, adjustment: "none" },
    { expense_id: "g", player_id: "C", amount_paise: 10000, adjustment: "fixed", fixed_paise: 10000 },
    { expense_id: "g", player_id: "D", amount_paise: 0, adjustment: "none" },
  ];
  it("counts whole-match and per-cost waivers and reductions", () => {
    expect(matchView({ expenses: ex, shares: sh, participants: ps, me: "A" }).waiverSummary).toBe("1 waived | 1 reduced");
    const perCost = sh.map((x) => (x.player_id === "B" ? { ...x, adjustment: "waived" as const, amount_paise: 0 } : x));
    expect(matchView({ expenses: ex, shares: perCost, participants: ps.map((p) => ({ ...p, waived: false })), me: "A" }).waiverSummary)
      .toBe("1 waived | 1 reduced");
    expect(matchView({ expenses: ex, shares: sh.map((x) => ({ ...x, adjustment: "none" as const })), participants: ps.map((p) => ({ ...p, waived: false })), me: "A" }).waiverSummary)
      .toBe("Nobody waived");
  });
  it("says how many of those who played share the cost", () => {
    expect(matchView({ expenses: ex, shares: sh, participants: ps, me: "A" }).myLines[0].how).toBe("Shared among 3 of 4");
  });
});


describe("who owes what: the sum for a player who paid upfront (owner, 10 Dec 2026)", () => {
  const ps = ["cap", "one", "eight"].map((id) => ({ player_id: id, waived: false, waive_reason: null }));
  const ex: MatchExpense[] = [
    { id: "g", amount_paise: 5600, category: "ground", description: null, paid_by: "cap", split_type: "all" },
    { id: "f", amount_paise: 5600, category: "food", description: null, paid_by: "eight", split_type: "selected" },
    { id: "d", amount_paise: 5000, category: "drinks", description: null, paid_by: "one", split_type: "single" },
  ];
  const sh: MatchShare[] = [
    { expense_id: "g", player_id: "cap", amount_paise: 1200, adjustment: "none" },
    { expense_id: "g", player_id: "one", amount_paise: 2200, adjustment: "none" },
    { expense_id: "g", player_id: "eight", amount_paise: 2200, adjustment: "none" },
    { expense_id: "f", player_id: "one", amount_paise: 2800, adjustment: "none" },
    { expense_id: "f", player_id: "eight", amount_paise: 2800, adjustment: "none" },
    { expense_id: "d", player_id: "one", amount_paise: 5000, adjustment: "none" },
  ];
  const rows = whoOwes({ participants: ps, expenses: ex, shares: sh, details: [], adjustmentDates: new Map(), name: (id) => id, me: "eight", appLabel: () => undefined });
  const net = (id: string) => rows.find((r) => r.player_id === id)!.netText;
  it("nets his share against what he paid", () => {
    expect(net("one")).toBe("₹100 share − ₹50 paid upfront = ₹50 to pay");
    expect(net("eight")).toBe("₹50 share − ₹56 paid upfront = team owes you ₹6");
    expect(net("cap")).toBe("₹12 share − ₹56 paid upfront = team owes him ₹44");
  });
});

describe("who owes what: who pays you back (owner, 10 Dec 2026)", () => {
  const ps = ["cap", "eight"].map((id) => ({ player_id: id, waived: false, waive_reason: null }));
  const ex: MatchExpense[] = [{ id: "f", amount_paise: 5600, category: "food", description: null, paid_by: "eight", split_type: "all" }];
  const sh: MatchShare[] = [
    { expense_id: "f", player_id: "cap", amount_paise: 2800, adjustment: "none" },
    { expense_id: "f", player_id: "eight", amount_paise: 2800, adjustment: "none" },
  ];
  const net = (me: string) => whoOwes({ participants: ps, expenses: ex, shares: sh, details: [], adjustmentDates: new Map(), name: (id) => id, me,
    appLabel: () => undefined, collector: { id: "cap", name: "Amandeep Singh" } }).find((r) => r.player_id === "eight")!.netText;
  it("the collector keeps his from what players pay, never owed (owner, 29 Dec 2026)", () => {
    const own = (me: string) => whoOwes({ participants: ps, expenses: [{ ...ex[0], paid_by: "cap" }], shares: sh, details: [], adjustmentDates: new Map(), name: (id) => id, me,
      appLabel: () => undefined, collector: { id: "cap", name: "Amandeep Singh" } }).find((r) => r.player_id === "cap")!.netText;
    expect(own("eight")).toBe("₹28 share − ₹56 paid upfront = he keeps ₹28 from what players pay");
    expect(own("cap")).toBe("₹28 share − ₹56 paid upfront = you keep ₹28 from what players pay");
  });
  it("names the collector to the player he owes", () => {
    expect(net("eight")).toBe("₹28 share − ₹56 paid upfront = team owes you ₹28. Amandeep will pay you back");
    expect(net("cap")).toBe("₹28 share − ₹56 paid upfront = team owes him ₹28");
  });
});
