import { describe, expect, it } from "vitest";
import type { MatchExpense, MatchShare } from "@shared/match-view";
import type { PayBack } from "@shared/pay-back";
import { backNote, dueFirst, playerStatus, shortNames, statementSplit, totalLine, whoGetsTheMoney, withPayers, type StatementPlayer } from "./statement-view";

const p = (o: Partial<StatementPlayer>): StatementPlayer => ({
  name: "Test Player", waived: false, waive_reason: null, share_paise: 1000, paid_paise: 1000, left_paise: 0, collector: false, paid_on: [], ...o,
});
// Old Tigers on Beta: Ammy paid ₹40 for the ground; four players at ₹10.
const ammy = p({ name: "Ammy", upfront_paise: 4000, owed_paise: 3000, owed_left_paise: 0,
  paid_back: [{ date: "2026-12-11", method: "Cash", amount_paise: 3000 }] });
const cap = p({ name: "Amandeep Singh", collector: true });
const cash = { date: "2026-12-11", method: "Cash", app: null };

describe("playerStatus (page 1)", () => {
  it("the collector, with what he does", () => {
    expect(playerStatus(cap, true)).toEqual({ tag: "COLLECTOR", tone: "own", detail: ["Collects the money and pays back"] });
    expect(playerStatus(cap)).toEqual({ tag: "COLLECTOR", tone: "own", detail: ["Collects the money"] });
  });
  it("paid back, with the amount, date and way", () =>
    expect(playerStatus(ammy)).toEqual({ tag: "PAID BACK", tone: "paid", detail: ["₹30 on 11 Dec, Cash"] }));
  it("still to get his money: gold, never red", () => {
    expect(playerStatus({ ...ammy, owed_left_paise: 3000, paid_back: [] })).toEqual({ tag: "₹30 TO GET", tone: "owes", detail: [] });
    expect(playerStatus({ ...ammy, owed_left_paise: 1000, paid_back: [{ date: "2026-12-11", method: "UPI", amount_paise: 2000 }] }))
      .toEqual({ tag: "₹10 TO GET", tone: "owes", detail: ["₹20 paid back on 11 Dec, UPI"] });
  });
  it("owed, but it went to his other dues", () => expect(playerStatus({ ...ammy, paid_back: [] }).tag).toBe("SETTLED"));
  it("waived, with why (the whole match, or each cost)", () => {
    expect(playerStatus(p({ share_paise: 0, paid_paise: 0, waived: true, waive_reason: "Birthday" }))).toEqual({ tag: "WAIVED", tone: "waived", detail: ["Birthday"] });
    expect(playerStatus(p({ share_paise: 0, paid_paise: 0, notes: ["Waived (Ground Fee): Player of the match"] })).detail).toEqual(["Player of the match"]);
  });
  it("paid, not paid, partly paid", () => {
    expect(playerStatus(p({ paid_how: [{ date: "2026-12-11", method: "UPI", app: "gpay" }] }))).toEqual({ tag: "PAID", tone: "paid", detail: ["11 Dec, Google Pay"] });
    expect(playerStatus(p({ paid_paise: 0, left_paise: 1000 }))).toEqual({ tag: "NOT PAID", tone: "due", detail: [] });
    expect(playerStatus(p({ paid_paise: 400, left_paise: 600, paid_how: [cash] }))).toEqual({ tag: "₹6 LEFT", tone: "due", detail: ["₹4 paid, 11 Dec, Cash", "₹4 paid"] });
  });
  it("several payments, and a shorter way to say it", () =>
    expect(playerStatus(p({ paid_how: [cash, { date: "2026-12-12", method: "UPI", app: null }] })).detail).toEqual(["11 Dec, Cash and 12 Dec, UPI", "2 payments, last on 12 Dec"]));
  it("nothing paid in: his upfront, or credit", () => {
    expect(playerStatus(p({ upfront_paise: 500 })).detail).toEqual(["From what he paid upfront"]);
    expect(playerStatus(p({})).detail).toEqual(["From his credit"]);
  });
  it("who owes first, then A to Z; and the Total row", () => {
    const late = p({ name: "Zed", paid_paise: 0, left_paise: 1000 });
    expect(dueFirst([cap, ammy, late]).map((x) => x.name)).toEqual(["Zed", "Amandeep Singh", "Ammy"]);
    expect(totalLine([cap, ammy, late])).toBe("1 still to pay");
    expect(totalLine([cap, { ...ammy, owed_left_paise: 1000 }])).toBe("₹10 still to pay back");
    expect(totalLine([cap, ammy])).toBe("Everyone has paid");
  });
});

describe("statementSplit (page 2)", () => {
  const names: Record<string, string> = { a: "Amandeep Singh", v: "Vikram Rao", d: "Dev Patel", r: "Rohan Verma", x: "Rahul Shah", y: "Rahul Sharma" };
  const cost = (id: string, category: MatchExpense["category"], amount_paise: number, o: Partial<MatchExpense> = {}): MatchExpense =>
    ({ id, category, description: null, amount_paise, paid_by: "a", split_type: "all", ...o });
  const share = (expense_id: string, player_id: string, amount_paise: number, o: Partial<MatchShare> = {}): MatchShare => ({ expense_id, player_id, amount_paise, adjustment: "none", ...o });
  const plays = (ids: string) => [...ids].map((player_id) => ({ player_id, waived: player_id === "d", waive_reason: player_id === "d" ? "Birthday" : null }));
  const make = (o: Partial<Parameters<typeof statementSplit>[0]>) =>
    statementSplit({ expenses: [], shares: [], participants: plays("avdr"), payBacks: new Map(), name: (id) => names[id], collector: "a", ...o });
  const expenses = [cost("g", "ground", 23000), cost("b", "balls", 9000, { paid_by: "v" }), cost("u", "umpire", 3000), cost("t", "travel", 500, { split_type: "single" })];
  const shares = [share("g", "a", 10000), share("g", "v", 10000), share("g", "d", 0), share("g", "r", 3000, { adjustment: "fixed", adjustment_reason: "Student / not earning" }),
    ...["a", "v", "r"].flatMap((i) => [share("b", i, 3000), share("u", i, 1000)]), share("b", "d", 0), share("u", "d", 0), share("t", "r", 500)];

  it("how each cost was split, the same ones together", () => {
    expect(make({ expenses, shares }).how).toEqual([
      { title: "Ground Fee", text: "Shared by 3 of 4 players, ₹100 each. Rohan pays ₹30 (Student / not earning). Waived for Dev (Birthday)." },
      { title: "Balls and Umpire", text: "Shared by 3 of 4 players: ₹30 and ₹10 each. Waived for Dev (Birthday)." },
      { title: "Travel", text: "Only Rohan, ₹5." },
    ]);
  });
  it("leftover rupees: says both amounts", () =>
    expect(make({ expenses: [cost("g", "ground", 1000)], shares: [share("g", "a", 400), share("g", "v", 300), share("g", "r", 300)], participants: plays("avr") }).how[0].text)
      .toBe("Shared by all 3 players, ₹3 or ₹4 each."));
  it("a cost added after the match was finalized is in it, so the pages agree", () => {
    const s = make({ expenses: [...expenses, cost("z", "other", 700, { adjustment_id: "adj" })], shares: [...shares, share("z", "a", 700)] });
    expect(s.columns).toHaveLength(5);
    expect(s.rows.reduce((t, r) => t + r.share, 0)).toBe(36200);
  });
  it("who gets the money, with the date the other player was paid back", () => {
    const back = (o: Partial<PayBack>): Map<string, PayBack> => new Map([["v", { player_id: "v", upfront_paise: 9000, share_paise: 14000, left_paise: 0, paid_back: [], ...o }]]);
    const few = { expenses: [cost("b", "balls", 9000, { paid_by: "v" })], shares: ["a", "v", "r"].map((i) => share("b", i, 3000)) };
    const done = make({ ...few, payBacks: back({ paid_back: [{ date: "2027-01-02", amount_paise: 6000, method: "upi" }] }) });
    expect(whoGetsTheMoney(done)).toBe("Everyone pays Amandeep, the collector. He then pays back any other player who is owed: Vikram got ₹60 on 2 Jan by UPI.");
    expect(backNote(done.rows.find((r) => r.name === "Vikram Rao")!)).toBe("paid back 2 Jan");
    const part = make({ ...few, payBacks: back({ left_paise: 2000, paid_back: [{ date: "2027-01-02", amount_paise: 4000, method: "cash" }] }) });
    expect(whoGetsTheMoney(part)).toContain("Vikram got ₹40 on 2 Jan in cash and still gets ₹20.");
    const wait = make({ ...few, payBacks: back({ left_paise: 6000 }) });
    expect(whoGetsTheMoney(wait)).toContain("Vikram will get ₹60.");
    expect(backNote(wait.rows.find((r) => r.name === "Vikram Rao")!)).toBe("still to get");
    expect(whoGetsTheMoney(make({ expenses: [cost("u", "umpire", 3000)], shares: ["a", "v", "r"].map((i) => share("u", i, 1000)) }))).toBe("Everyone pays Amandeep, the collector.");
  });
  it("someone who paid a cost but didn't play still shows on page 1", () => {
    const s = make({ expenses: [cost("b", "balls", 2000, { paid_by: "v" })], shares: [share("b", "a", 1000), share("b", "r", 1000)], participants: plays("ar"),
      payBacks: new Map([["v", { player_id: "v", upfront_paise: 2000, share_paise: 0, left_paise: 2000, paid_back: [] }]]) });
    const all = withPayers([cap], s);
    expect(all.map((x) => x.name)).toEqual(["Amandeep Singh", "Vikram Rao"]);
    expect(playerStatus(all[1]).tag).toBe("₹20 TO GET");
  });
  it("two players with one first name: full names", () => {
    const short = shortNames(["Rahul Shah", "Rahul Sharma", "Dev Patel"]);
    expect([short("Rahul Shah"), short("Dev Patel")]).toEqual(["Rahul Shah", "Dev"]);
  });
});
