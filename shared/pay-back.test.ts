import { describe, expect, it } from "vitest";
import { payBackView, toPayBacks } from "./pay-back";

const row = (left: number, back: [string, number, string | null][]) => ({ player_id: "ammy", upfront_paise: 4000, share_paise: 1000, left_paise: left,
  paid_back: back.map(([date, amount_paise, method]) => ({ date, amount_paise, method })) });
const show = (b: ReturnType<typeof row>, you = false) => {
  const v = payBackView(b, { you, costs: ["Ground Fee"], collector: "Amandeep Singh" });
  return { ...v, lines: v.lines.map((l) => [l.label, l.value, l.sub].filter(Boolean).join(": ")) };
};

describe("payBackView", () => {
  it("paid back once: amount, date and mode on their own lines", () => {
    expect(show(row(0, [["2026-12-11", 3000, "upi"]]))).toEqual({ done: true, label: "Paid back", note: null,
      lines: ["Paid upfront: ₹40 (Ground Fee)", "Share: ₹10", "Paid back: ₹30", "Date: 11 December, 2026", "Mode: UPI"] });
  });
  it("teammates don't get the mode", () => {
    expect(show(row(0, [["2026-12-11", 3000, null]])).lines).not.toContain("Mode: UPI");
    expect(show(row(1000, [["2026-12-11", 1000, null], ["2026-12-12", 1000, null]])).lines).toContain("Paid back: ₹10: 11 December, 2026");
  });
  it("part paid: each part on its own line, and what's left", () => {
    const v = show(row(500, [["2026-12-11", 2000, "cash"], ["2026-12-12", 500, "upi"]]), true);
    expect(v).toMatchObject({ done: false, label: "To get ₹5", note: "Amandeep will pay you back" });
    expect(v.lines).toEqual(["Paid upfront: ₹40 (Ground Fee)", "Your share: ₹10", "Paid back: ₹20: 11 December, 2026 | Cash",
      "Paid back: ₹5: 12 December, 2026 | UPI", "Still to pay back: ₹5"]);
  });
  it("nothing paid back because it went to his other dues", () => {
    expect(show(row(0, []))).toMatchObject({ done: true, label: "Settled",
      lines: ["Paid upfront: ₹40 (Ground Fee)", "Share: ₹10", "Used for other dues: ₹30"] });
  });
  it("reads the database's rows; none is fine", () => {
    expect(toPayBacks(null).size).toBe(0);
    expect(toPayBacks([{ ...row(0, []), upfront_paise: "4000" }]).get("ammy")!.upfront_paise).toBe(4000);
  });
});
