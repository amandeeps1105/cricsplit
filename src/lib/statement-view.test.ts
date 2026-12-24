import { describe, expect, it } from "vitest";
import { moneyMoved, payBackNotes, playerStatus, type StatementPlayer } from "./statement-view";

const p = (o: Partial<StatementPlayer>): StatementPlayer => ({
  name: "Test Player", waived: false, waive_reason: null, share_paise: 1000, paid_paise: 1000, left_paise: 0, collector: false, paid_on: [], ...o,
});
// Old Tigers on Beta: Ammy paid ₹40 for the ground; four players at ₹10.
const ammy = p({ name: "Ammy", upfront_paise: 4000, owed_paise: 3000, owed_left_paise: 0,
  paid_back: [{ date: "2026-12-11", method: "Cash", amount_paise: 3000 }] });
const cap = p({ name: "Amandeep Singh", collector: true });
const tp3 = p({ name: "Test Player 3", paid_how: [{ date: "2026-12-11", method: "Cash", app: null }] });
const tp4 = p({ name: "Test Player 4", paid_how: [{ date: "2026-12-11", method: "UPI", app: "gpay" }] });

describe("playerStatus", () => {
  it("the collector: Own share", () => expect(playerStatus(cap, null)).toEqual({ tag: "Own share", tone: "own", paidOn: "" }));
  it("paid back, with when and how", () => expect(playerStatus(ammy, null)).toEqual({ tag: "Paid back", tone: "back", paidOn: "11 Dec | Cash" }));
  it("still owed by the team", () => {
    expect(playerStatus({ ...ammy, owed_left_paise: 1000, paid_back: [{ date: "2026-12-11", method: "UPI", amount_paise: 2000 }] }, null))
      .toEqual({ tag: "Team owes ₹10", tone: "owes", paidOn: "₹20 back 11 Dec | UPI" });
  });
  it("waived, dated when finalized", () => {
    expect(playerStatus(p({ share_paise: 0, paid_paise: 0, waived: true }), "2026-12-10T08:00:00Z"))
      .toEqual({ tag: "Waived", tone: "waived", paidOn: "10 Dec" });
  });
  it("paid, with the app; due", () => {
    expect(playerStatus(tp4, null)).toEqual({ tag: "Paid", tone: "paid", paidOn: "11 Dec | Google Pay" });
    expect(playerStatus(p({ paid_paise: 400, left_paise: 600, paid_how: [{ date: "2026-12-11", method: "Cash", app: null }] }), null))
      .toEqual({ tag: "₹6 due", tone: "due", paidOn: "11 Dec | Cash" });
  });
});

describe("notes", () => {
  it("explains the pay-back under the table", () => {
    expect(payBackNotes([cap, ammy, tp3])).toEqual([
      "Ammy paid ₹40 upfront and his share is ₹10, so the team owed him ₹30. Paid back: ₹30 in cash on 11 Dec.",
    ]);
    expect(payBackNotes([cap, { ...ammy, owed_left_paise: 3000, paid_back: [] }])[0])
      .toBe("Ammy paid ₹40 upfront and his share is ₹10, so the team owed him ₹30. Still to pay back: ₹30 (Amandeep pays him once the others have paid).");
  });
  it("how the money moved adds up", () => {
    expect(moneyMoved([cap, ammy, tp3, tp4], [{ amount_paise: 4000, paid_by: "Ammy", category: "ground" }], () => "Ground Fee")).toEqual([
      "Ammy paid ₹40 upfront (Ground Fee).",
      "₹20 collected from 2 players for their shares.",
      "₹30 paid back to players who paid upfront.",
      "Nobody owes anything more for this match.",
    ]);
  });
});
