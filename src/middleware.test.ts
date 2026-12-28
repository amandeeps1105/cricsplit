import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// The login check: counts how often the middleware asks Supabase about the visitor.
type Claims = { data: { claims: { sub: string; phone: string; session_id: string } } | null; error: { name: string; code?: string } | null };
const getClaims = vi.fn(async (): Promise<Claims> => ({ data: null, error: null }));
const rpc = vi.fn(async (): Promise<{ data: unknown; error: unknown }> => ({ data: null, error: null }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({ auth: { getClaims }, rpc })),
}));

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const { middleware } = await import("./middleware");

const req = (path: string, cookie?: string) =>
  new NextRequest(`https://cricsplit.com${path}`, cookie ? { headers: { cookie } } : undefined);

describe("middleware: logged-out visitors on public pages (Vercel CPU, 16 Dec 2026)", () => {
  beforeEach(() => getClaims.mockClear());

  it("skips the login check on public pages when there is no login cookie", async () => {
    for (const path of ["/", "/login", "/privacy", "/check/ABC123"]) {
      const res = await middleware(req(path));
      expect(res.headers.get("location")).toBeNull();
    }
    expect(getClaims).not.toHaveBeenCalled();
  });

  it("still checks the login when a login cookie is present", async () => {
    await middleware(req("/", "sb-abc-auth-token=x"));
    await middleware(req("/", "sb-abc-auth-token.0=x"));
    expect(getClaims).toHaveBeenCalledTimes(2);
  });

  it("still checks a browser that was logged in here (so an ended login is explained)", async () => {
    await middleware(req("/login", "cs-in=1"));
    expect(getClaims).toHaveBeenCalledTimes(1);
  });

  it("still sends logged-out visitors on private pages to the login page", async () => {
    const res = await middleware(req("/dashboard"));
    expect(getClaims).toHaveBeenCalledTimes(1);
    expect(res.headers.get("location")).toContain("/login?next=%2Fdashboard");
  });

  it("still sends www to the single address", async () => {
    const res = await middleware(new NextRequest("https://www.cricsplit.com/", { headers: { host: "www.cricsplit.com" } }));
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("https://cricsplit.com/");
  });
});

describe("middleware: Supabase doesn't answer (28 Dec 2026)", () => {
  const COOKIE = "sb-abc-auth-token=x; cs-in=1";
  const never = () => new Promise<never>(() => {});
  const busy = (res: Response) => {
    expect(res.status).toBe(503);
    expect(res.headers.get("x-middleware-rewrite")).toContain("/busy.html");
    // Nobody is sent to log in, and no login cookie is touched.
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("set-cookie")).toBeNull();
  };
  beforeEach(() => { vi.useFakeTimers(); getClaims.mockReset(); rpc.mockReset(); rpc.mockResolvedValue({ data: null, error: null }); });
  afterEach(() => vi.useRealTimers());

  it("a silent login service: 'try again' after 8 seconds, still logged in, nothing opened", async () => {
    getClaims.mockImplementation(never);
    const page = middleware(req("/dashboard", COOKIE));
    await vi.advanceTimersByTimeAsync(8_000);
    busy(await page);
  });

  it("a login service that can't be reached: the same, at once", async () => {
    getClaims.mockResolvedValue({ data: null, error: { name: "AuthRetryableFetchError" } });
    busy(await middleware(req("/teams/1", COOKIE)));
  });

  it("a login that really ended is still ended", async () => {
    getClaims.mockResolvedValue({ data: null, error: { name: "AuthApiError", code: "session_not_found" } });
    expect((await middleware(req("/dashboard", COOKIE))).headers.get("location")).toContain("/auth/ended");
  });

  it("public pages open without an answer", async () => {
    getClaims.mockImplementation(never);
    const page = middleware(req("/login", COOKIE));
    await vi.advanceTimersByTimeAsync(8_000);
    const res = await page;
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("a silent 'newest login wins' check: the page opens after 5 seconds and it's asked again next time", async () => {
    getClaims.mockResolvedValue({ data: { claims: { sub: "u", phone: "919800000001", session_id: "s1" } }, error: null });
    rpc.mockImplementation(never);
    const page = middleware(req("/dashboard", `${COOKIE}; cs-seen=1`));
    await vi.advanceTimersByTimeAsync(5_000);
    const res = await page;
    expect(res.status).toBe(200);
    expect(res.cookies.get("cs-sid")).toBeUndefined();
  });
});
