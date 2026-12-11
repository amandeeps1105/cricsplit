import { describe, expect, it } from "vitest";
import { matchOwedMessage, paidForText, recordedMessage, type RecordedPayment } from "./payment-messages";

const base: RecordedPayment = {
  first_name: "Rahul", recorder_name: "Amandeep", team_name: "Sky Hawks", direction: "in", method: "upi",
  amount_paise: 50000, left_paise: 0, owed_back_paise: 0, proof_path: null, matches: [],
};

describe("paidForText", () => {
  it("names one match with its date", () => {
    expect(paidForText("Sky Hawks", [{ match_date: "2026-11-28", opponent: "Delhi Dominators" }]))
      .toBe("Sky Hawks vs Delhi Dominators (28 Nov)");
  });
  it("says how many matches and names the newest", () => {
    expect(paidForText("Sky Hawks", [
      { match_date: "2026-11-21", opponent: "Lions" }, { match_date: "2026-11-28", opponent: "Delhi Dominators" },
    ])).toBe("2 matches, latest Sky Hawks vs Delhi Dominators (28 Nov)");
  });
  it("copes with no opponent", () => {
    expect(paidForText("Sky Hawks", [{ match_date: "2026-12-05", opponent: null }])).toBe("the Sky Hawks match on 5 Dec");
  });
  it("money kept as credit", () => {
    expect(paidForText("Sky Hawks", [])).toBe("your Sky Hawks balance");
  });
});

describe("recordedMessage", () => {
  it("money in: template 1 with the mode filled in", () => {
    const m = recordedMessage({ ...base, matches: [{ match_date: "2026-11-28", opponent: "Delhi Dominators" }], left_paise: 25050 });
    expect(m).toEqual({
      kind: "payment_recorded",
      body: ["Rahul", "Amandeep", "₹500", "UPI", "Sky Hawks vs Delhi Dominators (28 Nov)", "Sky Hawks", "₹250.50"],
    });
    expect(recordedMessage({ ...base, method: "cash" })?.body[3]).toBe("cash");
  });
  it("pay-back in cash: template 2a as approved (7 values, names the match), no picture", () => {
    expect(recordedMessage({ ...base, direction: "out", method: "cash", amount_paise: 20000, owed_back_paise: 0,
      matches: [{ match_date: "2026-11-28", opponent: "Delhi Dominators" }] })).toEqual({
      kind: "money_sent", body: ["Rahul", "Amandeep", "Sky Hawks", "₹200", "Cash", "Sky Hawks vs Delhi Dominators (28 Nov)", "₹0"],
    });
  });
  it("pay-back by UPI: template 2b with the screenshot", () => {
    expect(recordedMessage({ ...base, direction: "out", amount_paise: 20000, owed_back_paise: 10000, proof_path: "t/p/x.jpg",
      matches: [{ match_date: "2026-11-28", opponent: "Delhi Dominators" }] })).toEqual({
      kind: "money_sent_screenshot", body: ["Rahul", "Amandeep", "Sky Hawks", "₹200", "Sky Hawks vs Delhi Dominators (28 Nov)", "₹100"],
      proofPath: "t/p/x.jpg",
    });
  });
  it("UPI pay-back without its screenshot: nothing is sent", () => {
    expect(recordedMessage({ ...base, direction: "out" })).toBeNull();
  });
  it("names fall back politely", () => {
    expect(recordedMessage({ ...base, first_name: "", recorder_name: null })?.body.slice(0, 2)).toEqual(["there", "Your captain"]);
  });
});

describe("matchOwedMessage", () => {
  it("fills the finalized-match message for a player the team owes", () => {
    expect(matchOwedMessage({
      first_name: "Ammy", team_name: "Sky Hawks", opponent: "Fiery Hunks", match_date: "2026-12-11",
      upfront_paise: 4000, share_paise: 1000, owed_paise: 3000, collector_name: "Amandeep", team_id: "t1",
    })).toEqual({ body: ["Ammy", "Sky Hawks vs Fiery Hunks (11 Dec)", "₹40", "₹10", "₹30", "Amandeep"], urlSuffix: "teams/t1" });
  });
});
