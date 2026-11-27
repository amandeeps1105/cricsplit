import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REPORT_REASONS, reasonLabel } from "./reports";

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
