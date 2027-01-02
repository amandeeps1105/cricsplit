import { describe, expect, it } from "vitest";
import { type Doubt, doubtText } from "./doubts";

const d = (kind: Doubt["kind"], o = {}): Doubt => ({ kind, player_id: "a", full_name: "Ammy", amount_paise: 100, paid_at: "2027-01-02T04:12:47Z", ...o });
describe("doubtText", () => {
  it("says nothing without a doubt", () => expect(doubtText([], { who: "Karan Singh", recording: true })).toBeNull());
  it("names the other payment, and what to do", () => {
    expect(doubtText([d("picture")], { who: "Karan Singh", recording: true }))
      .toBe("This looks like the screenshot used for Ammy's payment (₹1, 2 Jan). Record it only if your bank shows this money too.");
    expect(doubtText([d("utr")], { who: "Karan Singh", recording: false }))
      .toBe("This UTR was already used for Ammy's payment (₹1, 2 Jan). Check that your bank shows both before you approve.");
    expect(doubtText([d("ref")], { who: "Karan", recording: false })).toMatch(/^The code in this screenshot was already used for Ammy's payment/);
  });
  it("another player's code, and a former player", () => {
    expect(doubtText([d("ref_other", { amount_paise: null, paid_at: null })], { who: "Karan Singh", recording: true })).toMatch(/^The code in this screenshot is Ammy's, not Karan's\./);
    expect(doubtText([d("picture", { full_name: null })], { who: "Karan", recording: true })).toMatch(/a former player's payment/);
  });
});
