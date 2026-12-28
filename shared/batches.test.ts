import { describe, expect, it } from "vitest";
import { batches, onlyTeams } from "./batches";

describe("batches", () => {
  it("splits a list without losing any", () => {
    const ids = Array.from({ length: 45 }, (_, i) => i);
    expect(batches(ids).map((b) => b.length)).toEqual([20, 20, 5]);
    expect(batches(ids).flat()).toEqual(ids);
    expect(batches([])).toEqual([]);
  });
  it("asks for my teams only, unless there are too many to list", () => {
    const asked: string[][] = [];
    const q = { in(_c: string, v: string[]) { asked.push(v); return this; } };
    onlyTeams(q, ["a"]); onlyTeams(q, []); onlyTeams(q, Array(101).fill("x"));
    expect(asked).toEqual([["a"], []]);
  });
});
