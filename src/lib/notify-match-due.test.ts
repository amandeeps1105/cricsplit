import { describe, expect, it } from "vitest";
import { matchDueMessage } from "./notify";

const row = {
  player_id: "p", team_id: "t1", phone: "919876543210", first_name: "Rahul", team_name: "Sky Hawks", opponent: "Delhi Dominators",
  match_date: "2026-11-28", share_paise: 27300, owed_paise: 27300, pay_ref: "CS-7532EF", payee_name: "Amandeep Singh", payee_upi: "amandeep@okhdfc",
};

describe("matchDueMessage", () => {
  it("names the match, the share, what he owes and who to pay; QR for what he owes, reference first", () => {
    const m = matchDueMessage(row);
    expect(m.body).toEqual(["Rahul", "Sky Hawks v Delhi Dominators on 28 Nov", "273", "273", "Amandeep"]);
    expect(m.qr).toEqual({ upiId: "amandeep@okhdfc", payeeName: "Amandeep Singh", amountPaise: 27300, note: "CS-7532EF Rahul, Sky Hawks v Delhi Dominato 28 Nov" });
    expect(m.urlSuffix).toBe("teams/t1/pay");
  });
  it("owing for older matches too: the QR asks for all of it and the note names the team", () => {
    const m = matchDueMessage({ ...row, owed_paise: 54600, opponent: null });
    expect(m.body[1]).toBe("Sky Hawks on 28 Nov");
    expect(m.body[3]).toBe("546");
    expect(m.qr.amountPaise).toBe(54600);
    expect(m.qr.note).toBe("CS-7532EF Rahul, CricSplit Sky Hawks");
  });
});
