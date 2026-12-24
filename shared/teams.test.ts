import { describe, expect, it } from "vitest";
import {
  closeBlockers, collectSummary, collectorOf, creationAccess, duesRowLabel, homeSummary, isScheduled, lastPlayed, myTeamPosition, roleOf,
  sameNameLabels, teamsListMoney, teamsSharingAName, toDuesRows, toMyDues,
} from "./teams";
import { inviteText, reminderText, waLink } from "./share";
import { paymentMethodLabel } from "./upi";

const team = (id: string, captain: string, treasurer: string | null = null, closed: string | null = null) =>
  ({ id, captain_id: captain, treasurer_id: treasurer, closed_at: closed });
const dues = (team_id: string, net: number, extra: Partial<{ owed: number; paid: number; pending: number; status: "active" | "removed" }> = {}) => ({
  team_id, team_name: team_id.toUpperCase(), member_status: extra.status ?? "active",
  owed_paise: String(extra.owed ?? 0), paid_in_paise: String(extra.paid ?? 0), net_paise: String(net),
  pending_claims_paise: String(extra.pending ?? 0),
});

describe("roles", () => {
  it("captain, treasurer, player and who collects", () => {
    const t = team("t", "cap", "tre");
    expect(roleOf(t, "cap")).toBe("captain");
    expect(roleOf(t, "tre")).toBe("treasurer");
    expect(roleOf(t, "x")).toBe("player");
    expect(roleOf(t, null)).toBe("player");
    expect(collectorOf(t)).toBe("tre");
    expect(collectorOf(team("t", "cap"))).toBe("cap");
  });
});

describe("Home's money card", () => {
  it("a collector's positive balance is team money held, not a debt", () => {
    const teams = [team("a", "me"), team("b", "cap"), team("c", "cap", null, "2026-11-01")];
    const s = homeSummary(toMyDues([
      dues("a", 50000, { owed: 30000, paid: 0 }),
      dues("b", 25000, { owed: 100000, paid: 75000, pending: 10000 }),
      dues("c", 0),
    ]), teams, "me");
    expect(s.owe).toBe(25000);
    expect(s.holding).toBe(50000);
    expect(s.myInReview).toBe(10000);
    expect(s.owing.map((r) => r.team_id)).toEqual(["b"]);
    expect(s.settledPct).toBe(75); // only teams where I'm a player count
    expect(s.active.map((r) => r.team_id)).toEqual(["a", "b"]); // closed team left out
    expect(s.rows.find((r) => r.team_id === "a")?.role).toBe("captain");
  });
  it("settled counts what's left to pay, so money paid upfront or paid back to me doesn't skew it", () => {
    const one = (net: number, owed: number, paid: number) => {
      const s = homeSummary(toMyDues([dues("a", net, { owed, paid })]), [team("a", "cap")], "me");
      return [s.settledAll, s.settledPct];
    };
    expect(one(0, 104400, 101300)).toEqual([104400, 100]); // ₹1,013 paid in, ₹56 upfront, ₹25 paid back (Beta, 24 Dec 2026)
    expect(one(-558000, 102000, 0)).toEqual([102000, 100]); // paid far more than my share upfront: the team owes me
    expect(one(100, 104400, 104300)).toEqual([104300, 99]); // ₹1 left is never 100%
    expect(one(5000, 2000, 0)).toEqual([0, 0]); // never below zero
  });
  it("nothing owed: 100% settled; the team owing me shows as owed to me", () => {
    const s = homeSummary(toMyDues([dues("a", -2000)]), [team("a", "cap")], "me");
    expect(s.settledPct).toBe(100);
    expect(s.owedToMe).toBe(2000);
    expect(s.owe).toBe(0);
  });
});

describe("Teams list and team screen", () => {
  it("what's left to pay comes after In Review", () => {
    const m = teamsListMoney(toMyDues([dues("a", 30000, { pending: 10000 }), dues("b", 40000)]), [team("a", "cap"), team("b", "me")], "me");
    expect(m.get("a")).toEqual({ owe: 20000, holding: 0, owedToMe: 0 });
    expect(m.get("b")).toEqual({ owe: 0, holding: 40000, owedToMe: 0 });
    expect(myTeamPosition({ net_paise: 30000, pending_claims_paise: 10000 }, false)).toEqual({ balance: 30000, holding: 0, toPay: 20000 });
    expect(myTeamPosition({ net_paise: 30000, pending_claims_paise: 0 }, true)).toEqual({ balance: 0, holding: 30000, toPay: 0 });
  });
  it("still to collect, % collected and the dues lines", () => {
    const rows = toDuesRows([
      { player_id: "me", full_name: "Me", member_status: "active", verified: true, owed_paise: "0", paid_in_paise: "0", written_off_paise: "0", pending_claims_paise: "0", balance_paise: "-500", held_paise: "40000", net_paise: "39500" },
      { player_id: "p1", full_name: "P1", member_status: "active", verified: true, owed_paise: "20000", paid_in_paise: "0", written_off_paise: "0", pending_claims_paise: "5000", balance_paise: "20000", held_paise: "0", net_paise: "20000" },
      { player_id: "p2", full_name: "P2", member_status: "active", verified: true, owed_paise: "20000", paid_in_paise: "20000", written_off_paise: "0", pending_claims_paise: "0", balance_paise: "0", held_paise: "0", net_paise: "0" },
      { player_id: "p3", full_name: "P3", member_status: "removed", verified: true, owed_paise: "0", paid_in_paise: "1000", written_off_paise: "0", pending_claims_paise: "0", balance_paise: "-1000", held_paise: "0", net_paise: "-1000" },
    ]);
    const s = collectSummary(rows, "me");
    expect(s.toCollect).toBe(20000);
    expect(s.owing.map((d) => d.player_id)).toEqual(["p1"]);
    expect(s.collectedPct).toBe(50);
    expect(s.pendingClaims).toBe(1);
    expect(duesRowLabel(rows[0], "me")).toMatchObject({ isCollector: true, kind: "text", text: "Holding team money" });
    expect(duesRowLabel(rows[1], "me")).toMatchObject({ owes: true, kind: "in_review" });
    expect(duesRowLabel(rows[3], "me")).toMatchObject({ text: "Former member" });
  });
});

describe("creation access and closing", () => {
  it("follows the admin switches", () => {
    const off = [{ key: "teams_open", on_value: false }, { key: "matches_open", on_value: false }];
    expect(creationAccess(off, false, true)).toMatchObject({ canCreateTeam: false, canCreateMatch: false });
    expect(creationAccess(off, true, null)).toMatchObject({ canCreateTeam: true, canCreateMatch: true });
    expect(creationAccess([], false, false)).toMatchObject({ canCreateTeam: false, teamsBlocked: true, canCreateMatch: true });
    // W29: someone who already runs a team can't start another; the admin can.
    expect(creationAccess([], false, true, true)).toMatchObject({ canCreateTeam: false, runsTeam: true, canCreateMatch: true });
    expect(creationAccess([], true, true, true)).toMatchObject({ canCreateTeam: true, runsTeam: false });
    expect(creationAccess([], false, true)).toMatchObject({ canCreateTeam: true, oneTeamOnly: true, giveUpOpen: false });
    // W30: with new teams off he can ask; an approved request lets him start one, but not past the other rules.
    expect(creationAccess(off, false, true)).toMatchObject({ canAskForTeam: true });
    expect(creationAccess(off, false, true, false, true)).toMatchObject({ canCreateTeam: true, canAskForTeam: false });
    expect(creationAccess(off, false, true, true, true)).toMatchObject({ canCreateTeam: false, canAskForTeam: false });
    expect(creationAccess(off, false, false, false, true)).toMatchObject({ canCreateTeam: false, canAskForTeam: false });
    expect(creationAccess(off, true, null)).toMatchObject({ canAskForTeam: false });
    expect(creationAccess([], false, true)).toMatchObject({ canAskForTeam: false });
    expect(closeBlockers({ drafts: 1, in_review: 2, unsettled: 0 })).toEqual(["1 draft match to finalize or delete", "2 payments In Review"]);
  });
});

describe("WhatsApp texts and labels", () => {
  it("point at the given website", () => {
    expect(reminderText("https://beta.cricsplit.com", { name: "Rahul Sharma", teamName: "Sky Hawks", amountPaise: 45000 }))
      .toBe("Hi Rahul, a reminder from Sky Hawks: you have ₹450 pending for cricket.\nSee the details and mark it paid here: https://beta.cricsplit.com/dashboard");
    expect(inviteText("https://cricsplit.com", { name: "Asha V", teamName: "XI", captainName: null })).toContain("Your captain added you to XI");
    expect(waLink("a b", "919876543210")).toBe("https://wa.me/919876543210?text=a%20b");
    expect(paymentMethodLabel({ method: "upi", pay_app: "gpay" })).toBe("Google Pay");
  });
});

describe("teams with the same name (W31)", () => {
  const t = (id: string, name: string, captain: string) => ({ ...team(id, captain), name, short_id: "T-" + id.toUpperCase() });

  it("compares names whatever the capitals, spaces and dots", () => {
    const list = [t("a", "Office XI", "p1"), t("b", "office x.i.", "p2"), t("c", "Office XII", "p3")];
    expect(teamsSharingAName(list).map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("says nothing for a team with a name of its own", () => {
    expect(sameNameLabels([t("a", "Office XI", "p1"), t("c", "Lions", "p1")], new Map(), "p9").size).toBe(0);
  });
  it("names the captain, or says it's you", () => {
    const l = sameNameLabels([t("a", "Office XI", "me"), t("b", "Office XI", "p2")], new Map([["b", "Rohit Sharma"]]), "me");
    expect([l.get("a")?.text, l.get("b")?.text]).toEqual(["Captain: you", "Captain Rohit Sharma"]);
  });
  it("adds the team ID when the captain's name is the same too, or missing", () => {
    const list = [t("a", "Office XI", "p1"), t("b", "Office XI", "p2"), t("c", "Office XI", "p3")];
    const l = sameNameLabels(list, new Map([["a", "Rohit Sharma"], ["b", "rohit sharma"]]), "me");
    expect([...l.values()].map((x) => x.text)).toEqual(["Captain Rohit Sharma | T-A", "Captain rohit sharma | T-B", "T-C"]);
  });
  it("doesn't mix up two pairs that happen to share a captain", () => {
    const list = [t("a", "Lions", "p1"), t("b", "Lions", "p2"), t("c", "Tigers", "p1"), t("d", "Tigers", "p2")];
    const l = sameNameLabels(list, new Map([["a", "Ali"], ["b", "Ben"], ["c", "Ali"], ["d", "Ben"]]), "me");
    expect([...l.values()].every((x) => x.shortId === null)).toBe(true);
  });
});

it("lastPlayed: the latest day played; not today's match before its costs are shared", () => {
  const m = (match_date: string, status: string) => ({ match_date, status });
  expect(lastPlayed([m("2026-12-20", "finalized"), m("2026-12-24", "draft"), m("2026-12-22", "draft")], "2026-12-24")).toBe("2026-12-22");
  expect(lastPlayed([m("2026-12-22", "finalized"), m("2026-12-24", "finalized")], "2026-12-24")).toBe("2026-12-24");
  expect(lastPlayed([m("2026-12-25", "draft")], "2026-12-24")).toBeNull();
});

it("isScheduled: later days always; today until the costs are shared; never a past day", () => {
  const on = (match_date: string, status: string) => isScheduled({ match_date, status }, "2026-12-24");
  expect([on("2026-12-25", "draft"), on("2026-12-25", "finalized"), on("2026-12-24", "draft")]).toEqual([true, true, true]);
  expect([on("2026-12-24", "finalized"), on("2026-12-23", "draft"), on("2026-12-23", "finalized")]).toEqual([false, false, false]);
});
