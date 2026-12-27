import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REPORT_REASONS, reasonLabel, reportAbout, reportMatchRows, reportOutcome } from "./reports";

// The database decides which reasons exist and which are disputes; the words here must match it.
const sql = readFileSync(join(__dirname, "../supabase/migrations/20261127120000_reports_and_disputes.sql"), "utf8");

describe("report reasons match the database", () => {
  it("every reason offered is one the database accepts, for that kind of thing", () => {
    for (const [target, reasons] of Object.entries(REPORT_REASONS)) {
      const line = sql.split("\n").find((l) => l.includes(`target_kind = '${target}' and reason in (`))!;
      for (const r of reasons) expect(line).toContain(`'${r.value}'`);
    }
  });
  it("the money reasons are the disputes", () => {
    const kind = sql.slice(sql.indexOf("create function public.report_kind"), sql.indexOf("revoke execute on function public.report_kind"));
    for (const reasons of Object.values(REPORT_REASONS))
      for (const r of reasons) expect(kind.includes(`'${r.value}'`)).toBe(!!r.dispute);
    expect(reasonLabel("match", "did_not_play")).toBe("I didn't play this match");
  });
});

describe("a report in plain words", () => {
  it("says what it's about", () => {
    expect(reportAbout("payment", "₹510.00, 24 Nov")).toBe("About the ₹510 payment of 24 Nov");
    expect(reportAbout("payment", "₹1,510.50, 04 Dec")).toBe("About the ₹1,510.50 payment of 4 Dec");
    expect(reportAbout("payment", "₹510.00, Office XI")).toBe("About the ₹510 payment in Office XI");
    expect(reportAbout("match", "vs Rivals, 04 Nov")).toBe("About the match vs Rivals, 4 Nov");
    expect(reportAbout("player", "Rahul Sharma")).toBe("About Rahul Sharma");
    expect(reportAbout("payment", null)).toBe("About something that has since been removed");
  });
  it("with the match known: the payment's day, then the matches as rows", () => {
    const m = (n: number) => ({ id: `m${n}`, opponent: `Team ${n}`, match_date: `2026-11-0${n}`, venue: n === 1 ? null : "RS Park" });
    const more = { report_id: "r", paid_at: "2026-11-24T06:00:00Z", team_name: "Office XI", matches: [m(1), m(2)] };
    expect(reportAbout("payment", "₹510.00, Office XI", more)).toBe("About the ₹510 payment of 24 Nov, for");
    expect(reportAbout("match", "vs Rivals, 04 Nov", more)).toBeNull();
    expect(reportAbout("payment", "₹510.00, 24 Nov", { ...more, matches: [] })).toBe("About the ₹510 payment of 24 Nov. Not linked to a match.");
    expect(reportAbout("payment", "₹510.00, Office XI", { ...more, matches: [] })).toBe("About the ₹510 payment of 24 Nov in Office XI. Not linked to a match.");
    expect(reportMatchRows(more, false)).toEqual({ rows: [{ id: "m1", title: "vs Team 1", line: "1 Nov" }, { id: "m2", title: "vs Team 2", line: "2 Nov, RS Park" }], others: 0 });
    const five = reportMatchRows({ ...more, matches: [1, 2, 3, 4, 5].map(m) }, true);
    expect([five.rows.map((r) => r.id), five.others, five.rows[0].line]).toEqual([["m3", "m4", "m5"], 2, "Office XI, 3 Nov, RS Park"]);
    expect(reportMatchRows(undefined, true)).toEqual({ rows: [], others: 0 });
  });
  it("says where it stands", () => {
    expect(reportOutcome({ status: "open", resolution: null }, true)).toEqual({ did: "will check it", says: "No decision yet", hint: "Nothing changes until we decide", waiting: true });
    expect(reportOutcome({ status: "looking", resolution: null }, false)).toMatchObject({ did: "is checking", hint: undefined });
    expect(reportOutcome({ status: "dismissed", resolution: "Amount is correct" }, true)).toEqual({ did: "decided", says: "Amount is correct", waiting: false });
    expect(reportOutcome({ status: "resolved", resolution: null }, true).says).toBe("Resolved");
  });
});
