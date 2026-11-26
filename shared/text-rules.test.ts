import { describe, expect, it } from "vitest";
import { checkText } from "./text-rules";

describe("text rules (same as the database)", () => {
  it("player names: English letters, spaces and . ' -", () => {
    expect(checkText("playerName", "K. L. D'Souza-Rao")).toBeNull();
    expect(checkText("playerName", "Rahul 😀")).toMatch(/English letters/);
    expect(checkText("playerName", "अमनदीप")).toMatch(/English letters/);
    expect(checkText("playerName", "Player 7")).toMatch(/English letters/);
    expect(checkText("playerName", "a".repeat(51))).toMatch(/50 characters/);
  });
  it("team and opponent names allow numbers", () => {
    expect(checkText("teamName", "11 Stars XI")).toBeNull();
    expect(checkText("opponent", "Rivals 😈")).toMatch(/opponent's name/);
    expect(checkText("opponent", "")).toMatch(/Enter the opponent/);
  });
  it("ground and free text", () => {
    expect(checkText("ground", "Sector 21, Noida (Ground #2)")).toBeNull();
    expect(checkText("ground", "")).toMatch(/Enter the ground/);
    expect(checkText("text", "Ground fee: ₹500 (Sector 21), 2 balls & water!")).toBeNull();
    expect(checkText("text", "Balls 🏏")).toMatch(/no emojis/);
    expect(checkText("text", "<script>")).toMatch(/no emojis/);
  });
});
