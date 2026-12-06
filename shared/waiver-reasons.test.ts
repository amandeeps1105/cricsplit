import { describe, expect, it } from "vitest";
import { SOMETHING_ELSE, UNDO_PICKS, WAIVE_PICKS, undoReasonProblem, waiverReasonProblem } from "./waiver-reasons";

// Same examples as supabase/tests/waiver_reasons_test.sql (the database's copy of these rules).
describe("waiver reasons", () => {
  it("accepts every quick pick and real typed reasons", () => {
    for (const r of [...WAIVE_PICKS, ...UNDO_PICKS, "Left early, family function", "Kept wicket"]) expect(waiverReasonProblem(r)).toBeNull();
  });
  it("refuses empty, short, one-letter and junk reasons", () => {
    for (const r of [null, "", "   ", "na", "N/A", "nil", "NONE", "test", "ok", "abc", "asdf", "idk", "no reason", "No-Reason", "aaaaaa", "x", "ab", "1234", "!!!!", "zzzz zzzz"]) {
      expect(waiverReasonProblem(r)).not.toBeNull();
    }
    expect(waiverReasonProblem(SOMETHING_ELSE)).toBe("Type the reason.");
  });
  it("lets Undo waiver go without a reason, but not with a junk one", () => {
    expect(undoReasonProblem("")).toBeNull();
    expect(undoReasonProblem("na")).not.toBeNull();
    expect(undoReasonProblem("Waived by mistake")).toBeNull();
  });
});
