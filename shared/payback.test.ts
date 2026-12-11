import { describe, expect, it } from "vitest";
import { ownPocketQuestion, payBackReady, payBackWaitText } from "./payback";

describe("Pay Back waits for the money", () => {
  it("is ready once the money in hand covers the player", () => {
    expect(payBackReady(2500, 2500)).toEqual({ ready: true, held: 2500 });
    expect(payBackReady(9000, 2500).ready).toBe(true);
  });
  it("waits while there isn't enough, and a team that owes the collector holds nothing", () => {
    expect(payBackReady(1100, 2500)).toEqual({ ready: false, held: 1100 });
    expect(payBackReady(-4400, 2500)).toEqual({ ready: false, held: 0 });
  });
  it("says how much is in hand", () => {
    expect(payBackWaitText(1100, 2500)).toBe("Team money in hand: ₹11 of the ₹25 needed. Pay back once the others pay.");
    expect(payBackWaitText(0, 2500)).toBe("No team money in hand yet for the ₹25. Pay back once the others pay.");
  });
  it("asks before paying from your own pocket", () => {
    expect(ownPocketQuestion("Rahul", 2500)).toBe("Pay Rahul ₹25 from your own money now? The team pays you back as players pay.");
  });
});
