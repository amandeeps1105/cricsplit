import { describe, expect, it } from "vitest";
import { explainCosts, mySum } from "./split-explain";
import type { MatchExpense, MatchParticipant, MatchShare } from "./match-view";

const N: Record<string, string> = { cap: "Amandeep Singh", a: "Test Player Eight", b: "Test Player New", c: "Test Player One", d: "Test Player Two" };
const name = (id: string) => N[id];
const all = Object.keys(N);
const played: MatchParticipant[] = all.map((id) => ({ player_id: id, waived: false, waive_reason: null }));
const cost = (id: string, amount: number, split: MatchExpense["split_type"], paid_by = "cap", category: MatchExpense["category"] = "ground"): MatchExpense =>
  ({ id, amount_paise: amount * 100, category, description: null, paid_by, split_type: split });
const share = (expense_id: string, player_id: string, amount: number, adjustment: MatchShare["adjustment"] = "none", adjustment_reason: string | null = null): MatchShare =>
  ({ expense_id, player_id, amount_paise: amount * 100, adjustment, adjustment_reason });

describe("how the split works", () => {
  it("₹56 among 5: rounded down, the captain pays the extra ₹1", () => {
    const [x] = explainCosts({ costs: [cost("g", 56, "all")], participants: played, name, me: "b",
      shares: [share("g", "cap", 12), ...["a", "b", "c", "d"].map((p) => share("g", p, 11))] });
    expect(x.title).toBe("Ground Fee");
    expect(x.paidBy).toBe("Amandeep Singh");
    expect(x.sentences[0]).toBe("Shared by everyone who played (5): Amandeep Singh, Test Player Eight, Test Player New (you), Test Player One and Test Player Two.");
    expect(x.sentences[1]).toBe("₹56 for 5 players: ₹11.20 each, rounded down to ₹11. Amandeep Singh pays the extra ₹1 so it adds up.");
  });

  it("a reduced fee, with the reason, by name", () => {
    const [x] = explainCosts({ costs: [cost("g", 56, "all")], participants: played, name, me: null,
      shares: [share("g", "cap", 13), share("g", "a", 10, "fixed", "Student / not earning"), ...["b", "c", "d"].map((p) => share("g", p, 11))] });
    expect(x.people.find((p) => p.player_id === "a")!.note).toBe("Reduced to ₹10: Student / not earning");
    expect(x.sentences[1]).toBe("₹56 less ₹10 in reduced fees leaves ₹46 for 4 players: ₹11.50 each, rounded down to ₹11. Amandeep Singh pays the extra ₹2 so it adds up.");
  });

  it("an older match rounded to the nearest rupee reads as what was charged", () => {
    const [x] = explainCosts({ costs: [cost("g", 56, "all")], participants: played, name, me: null,
      shares: [share("g", "cap", 10), share("g", "a", 10, "fixed"), ...["b", "c", "d"].map((p) => share("g", p, 12))] });
    expect(x.sentences[1]).toBe("₹56 less ₹10 in reduced fees leaves ₹46 for 4 players: ₹11.50 each, rounded up to ₹12. Amandeep Singh pays ₹2 less so it adds up.");
  });

  it("match fee waived, food for some, drinks for one", () => {
    const p2 = played.map((p) => p.player_id === "c" ? { ...p, waived: true, waive_reason: "Player of the match" } : p);
    const out = explainCosts({ costs: [cost("g", 40, "all"), cost("f", 30, "selected", "a", "food"), cost("d", 50, "single", "c", "drinks")], participants: p2, name, me: "c",
      shares: [...["cap", "a", "b", "d"].map((p) => share("g", p, 10)), share("g", "c", 0),
        share("f", "a", 10), share("f", "b", 10), share("f", "c", 10), share("d", "c", 50)] });
    expect(out[0].people.find((p) => p.player_id === "c")!.note).toBe("Match fee waived: Player of the match");
    expect(out[0].sentences[1]).toBe("₹40 for 4 players (1 waived): ₹10 each.");
    expect(out[1].sentences).toEqual(["Shared by 3 of the 5 who played: Test Player Eight, Test Player New and Test Player One (you).", "₹30 for 3 players: ₹10 each."]);
    expect(out[2].sentences).toEqual(["Charged to Test Player One only: ₹50."]);
    expect(mySum({ costs: [cost("g", 40, "all"), cost("f", 30, "selected", "a", "food"), cost("d", 50, "single", "c", "drinks")],
      shares: [share("f", "c", 10), share("d", "c", 50), share("g", "c", 0)], me: "c" })!.text)
      .toBe("Your share ₹60 − paid upfront ₹50 = you owe ₹10 for this match's costs.");
  });

  it("the payer who is owed back", () => {
    const s = mySum({ costs: [cost("g", 56, "all")], shares: [share("g", "cap", 12)], me: "cap" })!;
    expect(s.text).toBe("Your share ₹12 − paid upfront ₹56 = the team owes you ₹44 for this match's costs.");
    expect(mySum({ costs: [cost("g", 56, "all")], shares: [share("g", "cap", 12)], me: "zz" })).toBeNull();
  });
});
