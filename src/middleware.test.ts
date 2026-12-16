import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// The login check: counts how often the middleware asks Supabase about the visitor.
const getClaims = vi.fn(async () => ({ data: null, error: null }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({ auth: { getClaims }, rpc: vi.fn(async () => ({ data: null, error: null })) })),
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
