import { describe, expect, it } from "vitest";
import { leftToPay, paymentStatus, payPosition, recordedAt, reversible, teamPaymentsView, undoable, whoLabel } from "./payments";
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
  it("a recorded payment counts from midday India time, never the future", () => {
    const now = new Date("2026-11-24T05:00:00Z");
    expect(recordedAt("2026-11-20", now)).toBe("2026-11-20T12:00:00+05:30");
    expect(recordedAt("2026-11-24", now)).toBe(now.toISOString());
  });
});

describe("reversible", () => {
  const now = new Date("2026-11-25T00:00:00Z").getTime();
  const base = { status: "confirmed", method: "upi", paid_at: "2026-10-01T00:00:00Z" };
  it("allows Reverse for 30 days after approval", () => {
    expect(reversible({ ...base, confirmed_at: "2026-10-27T00:00:00Z" }, now)).toBe(true);
    expect(reversible({ ...base, confirmed_at: "2026-10-25T00:00:00Z" }, now)).toBe(false);
  });
  it("falls back to the payment date when there is no approval time", () => {
    expect(reversible({ ...base, confirmed_at: null }, now)).toBe(false);
    expect(reversible({ ...base, paid_at: "2026-11-20T00:00:00Z" }, now)).toBe(true);
  });
  it("lets the admin reverse old payments", () => {
    expect(reversible({ ...base, confirmed_at: "2026-09-01T00:00:00Z" }, now, true)).toBe(true);
  });
  it("never for write-offs or payments that aren't approved", () => {
    expect(reversible({ ...base, method: "write_off", confirmed_at: "2026-11-24T00:00:00Z" }, now, true)).toBe(false);
    expect(reversible({ ...base, status: "claimed", confirmed_at: "2026-11-24T00:00:00Z" }, now, true)).toBe(false);
  });
});
