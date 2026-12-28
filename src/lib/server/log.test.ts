import { spawnSync } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";

const logged = vi.fn();
const warned = vi.fn();
const flush = vi.fn(async () => true);
const later: (() => Promise<void>)[] = [];
let inRequest = true;
vi.mock("@sentry/nextjs", () => ({ logger: { error: logged, warn: warned }, flush }));
vi.mock("next/server", () => ({
  after: (fn: () => Promise<void>) => { if (!inRequest) throw new Error("outside a request"); later.push(fn); },
}));
const { serverLog } = await import("./log");

describe("serverLog (kept 30 days in Sentry's Logs)", () => {
  const out = vi.spyOn(console, "error").mockImplementation(() => {});
  beforeEach(() => { logged.mockClear(); flush.mockClear(); out.mockClear(); later.length = 0; inRequest = true; });

  it("writes the same text to the server logs and Sentry, with nothing personal in it", () => {
    serverLog("failed for 91******3210: no such user +919876543210, rahul@okaxis, a@b.com, 412345678901", { area: "login", code: "x rahul@okaxis", status: 500, other: undefined });
    const text = "failed for 91******3210: no such user [number], [hidden], [hidden], [utr]";
    expect(JSON.parse(String(out.mock.calls[0][0]))).toEqual({ level: "error", message: text, area: "login", code: "x [hidden]", status: 500 });
    expect(logged).toHaveBeenCalledWith(text, { area: "login", code: "x [hidden]", status: 500 });
  });

  it("a refusal on purpose is a warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    serverLog("limit reached", { area: "login", level: "warn" });
    expect(JSON.parse(String(warn.mock.calls[0][0]))).toEqual({ level: "warn", message: "limit reached", area: "login" });
    expect(warned).toHaveBeenCalledWith("limit reached", { area: "login" });
    expect(logged).not.toHaveBeenCalled();
  });

  it("sends it only after the answer has gone out", async () => {
    serverLog("x", { area: "login" });
    expect(flush).not.toHaveBeenCalled();
    await later[0]();
    expect(flush).toHaveBeenCalledTimes(1);
  });

  it("never breaks the caller outside a request", () => {
    inRequest = false;
    expect(() => serverLog("x", { area: "login" })).not.toThrow();
  });

  it("is the only way the server writes a problem (so nothing skips the masking)", () => {
    const found = spawnSync("grep", ["-rnE", "console(\\.(error|warn|log)|\\[.*\\])\\(", "src/app/api", "src/lib/server", "src/lib/actions", "--include=*.ts"], { encoding: "utf8" }).stdout
      .split("\n").filter((l) => l && !l.includes(".test.ts") && !l.startsWith("src/lib/server/log.ts:"));
    expect(found).toEqual([]);
  });
});
