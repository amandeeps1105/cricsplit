import { describe, expect, it, vi } from "vitest";
import { BANNED_NUMBER, codeLimitRefusal, SITE_BUSY, TOO_MANY_FOR_NUMBER } from "./code-limit";

describe("WhatsApp code sender: code limits", () => {
  it("sends when the database says ok, and asks about the right number", async () => {
    const check = vi.fn(async () => "ok" as const);
    expect(await codeLimitRefusal("919800000001", check, () => {})).toBeNull();
    expect(check).toHaveBeenCalledWith("919800000001");
  });

  it("refuses with a friendly message when a limit is reached", async () => {
    expect(await codeLimitRefusal("919800000001", async () => "number", () => {})).toBe(TOO_MANY_FOR_NUMBER);
    expect(await codeLimitRefusal("919800000001", async () => "busy", () => {})).toBe(SITE_BUSY);
  });

  it("a banned number gets no code, and is told it's banned", async () => {
    expect(await codeLimitRefusal("919800000001", async () => "banned", () => {})).toBe(BANNED_NUMBER);
    expect(BANNED_NUMBER).toBe("This account has been banned from CricSplit, so it can't be used. To find out why or to appeal, email hello@cricsplit.com.");
  });

  it("still sends (and logs) when it can't check, so a hiccup can't lock everyone out", async () => {
    const log = vi.fn();
    expect(await codeLimitRefusal("919800000001", null, log)).toBeNull();
    expect(await codeLimitRefusal("919800000001", async () => { throw new Error("down"); }, log)).toBeNull();
    expect(await codeLimitRefusal("919800000001", async () => "denied", log)).toBeNull();
    expect(log).toHaveBeenCalledTimes(3);
    expect(log.mock.calls.join(" ")).not.toContain("919800000001");
  });
});
