import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const log = vi.fn();
vi.mock("./log", () => ({ serverLog: log }));
const noted = vi.fn();
vi.mock("./answered", () => ({ noteUnanswered: noted }));
const { aboutIn, nameOf, watchedFetch } = await import("./watched-fetch");

const URL_ = "https://x.supabase.co/rest/v1/rpc/save_expense?team=eq.0b9f7c1e";
/** Supabase's answer, with the address a real one carries. */
const answer = (body: unknown, status: number, url = URL_) => {
  const r = new Response(body === null ? null : JSON.stringify(body), { status });
  Object.defineProperty(r, "url", { value: url });
  const clone = r.clone.bind(r);
  r.clone = () => clone();
  return r;
};
const get = async (r: Response, url = URL_) => { vi.stubGlobal("fetch", vi.fn(async () => r)); return watchedFetch(url, { method: "POST" }); };

describe("watchedFetch", () => {
  beforeEach(() => { log.mockClear(); noted.mockClear(); });
  afterEach(() => vi.unstubAllGlobals());

  it("logs a failure nobody planned for: what, code and rule, never what was typed", async () => {
    const res = await get(answer({ code: "23514", message: 'new row for relation "expenses" violates check constraint "expenses_amount_ok"', details: "Failing row contains (Rahul, 500)" }, 400));
    expect(log).toHaveBeenCalledWith("save_expense failed", { area: "database", call: "save_expense", status: 400, ms: expect.any(Number), code: "23514", about: "expenses_amount_ok" });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/Rahul|500\)|0b9f7c1e/);
    // The caller still reads the answer itself.
    expect((await res.json()).code).toBe("23514");

    log.mockClear();
    await get(answer({ code: "22P02", message: 'invalid input syntax for type uuid: "Rahul Sharma"' }, 400));
    expect(log).toHaveBeenCalledWith("save_expense failed", expect.objectContaining({ code: "22P02", about: undefined }));
    expect(JSON.stringify(log.mock.calls)).not.toContain("Rahul");
  });

  it("nothing for a normal answer, a refusal in words, an ended login or a wrong code", async () => {
    await get(answer([], 200));
    await get(answer({ code: "42501", message: "Only the captain can remove players" }, 403));
    await get(answer({ code: "PGRST301", message: "JWT expired" }, 401));
    await get(answer({ code: "otp_expired", message: "Token has expired" }, 403, "https://x.supabase.co/auth/v1/verify"));
    expect(log).not.toHaveBeenCalled();
  });

  it("logs a broken service, and one that doesn't answer (and passes the error on)", async () => {
    await get(answer(null, 503, "https://x.supabase.co/storage/v1/object/secret-name.jpg"), "https://x.supabase.co/storage/v1/object/secret-name.jpg");
    expect(log).toHaveBeenCalledWith("storage/object failed", expect.objectContaining({ status: 503 }));
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret-name");
    log.mockClear();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    await expect(watchedFetch(URL_)).rejects.toThrow("fetch failed");
    expect(log).toHaveBeenCalledWith("save_expense got no answer", expect.objectContaining({ result: "no_answer" }));
    log.mockClear();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new DOMException("left", "AbortError"); }));
    await expect(watchedFetch(URL_)).rejects.toThrow();
    expect(log).not.toHaveBeenCalled();
  });

  it("gives up on a silent database after 12 seconds, on files after 30, and the page is told", async () => {
    const limits = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => AbortSignal.abort(new DOMException("late", "TimeoutError")));
    vi.stubGlobal("fetch", vi.fn(async (_: unknown, init?: RequestInit) => { init?.signal?.throwIfAborted(); return new Response("[]"); }));
    await expect(watchedFetch(URL_)).rejects.toThrow("late");
    expect(limits).toHaveBeenLastCalledWith(12_000);
    expect(noted).toHaveBeenCalledTimes(1);
    await expect(watchedFetch("https://x.supabase.co/storage/v1/object/a.jpg")).rejects.toThrow("late");
    expect(limits).toHaveBeenLastCalledWith(30_000);
    limits.mockRestore();
  });

  it("a page is told about a broken answer too, not about an ordinary refusal", async () => {
    await get(answer({ code: "57014", message: "canceling statement due to statement timeout" }, 500));
    expect(noted).toHaveBeenCalledTimes(1);
    await get(answer({ code: "42501", message: "Only the captain can remove players" }, 403));
    expect(noted).toHaveBeenCalledTimes(1);
  });

  it("names", () => {
    expect(nameOf("https://x.co/rest/v1/teams?id=eq.1")).toBe("teams");
    expect(nameOf(new URL("https://x.co/auth/v1/token?x=1"))).toBe("auth/token");
    expect(aboutIn('duplicate key value violates unique constraint "payments_utr_once"')).toBe("payments_utr_once");
    expect(aboutIn("hello")).toBeUndefined();
  });
});
