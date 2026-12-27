import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REPORT_REASONS, reasonLabel, reportAbout, reportOutcome } from "./reports";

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
  it("says where it stands", () => {
    expect(reportOutcome({ status: "open", resolution: null }, true)).toEqual({ did: "will check it", says: "No decision yet", hint: "Nothing changes until we decide", waiting: true });
    expect(reportOutcome({ status: "looking", resolution: null }, false)).toMatchObject({ did: "is checking", hint: undefined });
    expect(reportOutcome({ status: "dismissed", resolution: "Amount is correct" }, true)).toEqual({ did: "decided", says: "Amount is correct", waiting: false });
    expect(reportOutcome({ status: "resolved", resolution: null }, true).says).toBe("Resolved");
  });
});
