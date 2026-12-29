import { describe, expect, it } from "vitest";
import { paidCount } from "./matches";

describe("paidCount", () => {
  it("says how many have paid, and Everyone paid once all have", () => {
    expect(paidCount({ players_paid: 1, players_due: 11 })).toBe("1 of 11 paid");
    expect(paidCount({ players_paid: 10, players_due: 11 })).toBe("10 of 11 paid");
    expect(paidCount({ players_paid: 11, players_due: 11 })).toBe("Everyone paid");
    expect(paidCount({ players_paid: 1, players_due: 1 })).toBe("1 of 1 paid");
  });
});
