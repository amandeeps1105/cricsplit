import { describe, expect, it } from "vitest";
import { leftToPay, paidForLabel, paidWhen, paymentStatus, payPosition, recordedAt, reversible, takenBackText, teamPaymentsView, undoable, whoLabel } from "./payments";
import type { DuesRow } from "./teams";

describe("payPosition", () => {
  it("a player pays what he owes less what's In Review", () => {
    expect(payPosition({ balance: 100000, pending: 30000, held: 0, net: 100000 }, false)).toMatchObject({ toPay: 70000, holding: 0, passOn: 0 });
  });
  it("the collector never pays himself: a plus is money he holds", () => {
    expect(payPosition({ balance: 0, pending: 0, held: 0, net: 250000 }, true)).toMatchObject({ toPay: 0, holding: 250000, teamOwesMe: 0 });
    expect(payPosition({ balance: 0, pending: 0, held: 0, net: -40000 }, true)).toMatchObject({ teamOwesMe: 40000 });
  });
  it("a former treasurer passes on only what he holds beyond what the team owes him", () => {
    expect(payPosition({ balance: 0, pending: 0, held: 90000, net: 60000 }, false)).toMatchObject({ passOn: 60000, heldByMe: 90000 });
  });
});

describe("the Payments tab", () => {
  it("adds up what's left to pay, never to a team I collect for", () => {
    const dues = [
      { team_id: "a", team_name: "A", net_paise: 50000, pending_claims_paise: 20000 },
      { team_id: "b", team_name: "B", net_paise: 70000, pending_claims_paise: 0 },
      { team_id: "c", team_name: "C", net_paise: 10000, pending_claims_paise: 10000 },
    ];
    expect(leftToPay(dues, new Set(["b"]))).toEqual({ owing: [{ team_id: "a", team_name: "A", owe: 30000 }], owe: 30000 });
  });
});

const due = (id: string, name: string, net: number, held = 0, member_status: "active" | "removed" = "active") =>
  ({ player_id: id, full_name: name, net_paise: net, held_paise: held, member_status }) as unknown as DuesRow;

describe("a team's Payments screen", () => {
  const v = teamPaymentsView([due("cap", "Cap", 120000), due("a", "Asha", 30000), due("b", "Bala", 50000), due("c", "Chetan", -20000),
    due("d", "Dev", 0), due("e", "Esha", 0, 0, "removed"), due("f", "Farah", 40000, 60000)], "cap");
  it("splits who owes, who's owed and who holds team money", () => {
    expect(v.holding).toBe(120000);
    expect(v.owing.map((d) => d.player_id)).toEqual(["b", "a"]);
    expect(v.owed.map((d) => d.player_id)).toEqual(["c"]);
    expect(v.holders.map((d) => [d.player_id, d.passOn])).toEqual([["f", 40000]]);
  });
  it("offers cash from those owing first, then the current squad; people who left only while they owe", () => {
    expect(v.cashFrom.map((d) => d.player_id)).toEqual(["b", "a", "c", "d", "f"]);
  });
});

describe("small helpers", () => {
  it("labels payments and people", () => {
    expect(paymentStatus({ status: "rejected", not_received: true }).label).toBe("Not received");
    expect(paymentStatus({ status: "rejected", not_received: false }).label).toBe("Reversed");
    expect(whoLabel({ full_name: "Asha", member_status: "removed" })).toBe("Asha (left the team)");
    expect(whoLabel({ full_name: "Former player", member_status: "removed" })).toBe("Former player (account deleted)");
  });
  it("undo lasts 7 days", () => {
    const now = Date.parse("2026-11-24T00:00:00Z");
    expect(undoable({ status: "rejected", rejected_at: "2026-11-20T00:00:00Z" }, now)).toBe(true);
    expect(undoable({ status: "rejected", rejected_at: "2026-11-10T00:00:00Z" }, now)).toBe(false);
  });
  it("a payment recorded for today keeps its real time; an earlier day gets midday India time", () => {
    const evening = new Date("2026-12-04T14:33:00Z");   // 8:03 pm in India
    expect(recordedAt("2026-12-04", evening)).toBe(evening.toISOString());
    expect(recordedAt("2026-12-01", evening)).toBe("2026-12-01T12:00:00+05:30");
    const lateNight = new Date("2026-12-04T19:00:00Z"); // 12:30 am on 5 Dec in India
    expect(recordedAt("2026-12-05", lateNight)).toBe(lateNight.toISOString());
    expect(recordedAt("2026-12-04", lateNight)).toBe("2026-12-04T12:00:00+05:30");
  });
  it("shows a recorded earlier day as the date alone, every other payment with its time", () => {
    expect(paidWhen("2026-12-01T12:00:00+05:30")).toBe("1 Dec");
    expect(paidWhen("2026-12-04T14:33:00.000Z")).toMatch(/^4 Dec, 8:03\s?pm$/);
    expect(paidWhen("2026-12-04T06:30:00.123Z")).toMatch(/^4 Dec, 12:00\s?pm$/);
  });
});

describe("reversible", () => {
  const now = new Date("2026-11-25T00:00:00Z").getTime();
  const p = { status: "confirmed", method: "upi" };
  it("allows Reverse until the freeze time", () => {
    expect(reversible(p, "2026-11-26T00:00:00Z", now)).toBe(true);
    expect(reversible(p, "2026-11-24T00:00:00Z", now)).toBe(false);
  });
  it("lets the admin reverse frozen payments", () => {
    expect(reversible(p, "2026-10-01T00:00:00Z", now, true)).toBe(true);
  });
  it("leaves it to the database when the freeze time is unknown", () => {
    expect(reversible(p, null, now)).toBe(true);
  });
  it("never for write-offs or payments that aren't approved", () => {
    expect(reversible({ ...p, method: "write_off" }, null, now, true)).toBe(false);
    expect(reversible({ ...p, status: "claimed" }, null, now, true)).toBe(false);
  });
});

describe("paidForLabel", () => {
  const p = { direction: "in", method: "cash", status: "confirmed" };
  it("names the match or matches a payment paid for", () => {
    expect(paidForLabel(p, [{ opponent: "Royal Strikers", match_date: "2026-11-04" }])).toBe("For Royal Strikers | 4 Nov");
    expect(paidForLabel(p, [{ opponent: "Royal Strikers", match_date: "2026-11-04" }, { opponent: "Thunder XI", match_date: "2026-10-28" }]))
      .toBe("For Royal Strikers (4 Nov), Thunder XI (28 Oct)");
    expect(paidForLabel(p, [1, 2, 3].map((d) => ({ opponent: "X", match_date: `2026-11-0${d}` })))).toBe("For 3 matches");
    expect(paidForLabel(p, [])).toBe("Paid ahead");
  });
  it("leaves out pay-backs, write-offs and rejected payments", () => {
    expect(paidForLabel({ ...p, direction: "out" }, [])).toBeNull();
    expect(paidForLabel({ ...p, method: "write_off" }, [])).toBeNull();
    expect(paidForLabel({ ...p, status: "rejected" }, [])).toBeNull();
  });
});

describe("takenBackText", () => {
  it("counts in plain words", () => {
    expect(takenBackText(1)).toBe("Took back 1 payment in the last 30 days");
    expect(takenBackText(3)).toBe("Took back 3 payments in the last 30 days");
  });
});
