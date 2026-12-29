import { describe, expect, it } from "vitest";
import { payersFor } from "./payers";

const [cap, tre, ravi, neha] = ["Cap", "Tre", "Ravi", "Neha"].map((name) => ({ id: name.toLowerCase(), name }));
const managers = { captain: cap, treasurer: tre };

describe("who paid for a cost", () => {
  it("asks when the captain adding it isn't playing, and still lets him pick himself", () => {
    const r = payersFor({ playing: [ravi, neha], managers, me: "cap", saved: null });
    expect(r.start).toBe("");
    expect(r.payers.map((p) => p.name)).toEqual(["Ravi", "Neha", "Cap (captain, not playing)", "Tre (treasurer, not playing)"]);
  });
  it("starts on the captain when he plays, and names nobody twice", () => {
    const r = payersFor({ playing: [cap, ravi], managers: { captain: cap, treasurer: cap }, me: "cap", saved: null });
    expect(r).toEqual({ payers: [cap, ravi], start: "cap" });
  });
  it("always shows who is saved on the cost, even when he left the match", () => {
    const r = payersFor({ playing: [ravi], managers: { captain: cap, treasurer: null }, me: "cap", saved: neha });
    expect(r.start).toBe("neha");
    expect(r.payers.at(-1)).toEqual({ id: "neha", name: "Neha (not playing)" });
  });
});
