import { describe, expect, it } from "vitest";
import { placeNote } from "./place-note";

const screen = { top: 16, bottom: 784, gap: 4 };
describe("placeNote", () => {
  it("under the ⓘ when it fits", () => {
    expect(placeNote({ anchorTop: 100, anchorBottom: 124, height: 300, ...screen }).top).toBe(128);
  });
  it("above it when there's no room below", () => {
    expect(placeNote({ anchorTop: 580, anchorBottom: 604, height: 300, ...screen }).top).toBe(276);
  });
  it("neither side has room: moved so the whole note still shows", () => {
    const p = placeNote({ anchorTop: 380, anchorBottom: 404, height: 500, ...screen });
    expect(p.top).toBe(284);
    expect(p.top + 500).toBeLessThanOrEqual(784);
  });
  it("taller than the screen: the full height, and it scrolls", () => {
    expect(placeNote({ anchorTop: 380, anchorBottom: 404, height: 2000, ...screen })).toEqual({ top: 16, maxHeight: 768 });
  });
});
