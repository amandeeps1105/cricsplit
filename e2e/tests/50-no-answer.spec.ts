import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, newPerson, sql, test, tokenFor, uid } from "./helpers";

/** Supabase goes silent (28 Dec 2026): the page gives up, says so honestly, and nobody is logged out. */
const signal = (what: "postgrest" | "gateway", s: "STOP" | "CONT") =>
  execSync(`kill -${s} ${readFileSync(`${process.cwd()}/e2e/.run/${what}.pid`, "utf8").trim()}`);

test.describe("No answer", () => {
  test.setTimeout(90_000);
  test.afterEach(() => { signal("postgrest", "CONT"); signal("gateway", "CONT"); });

  // Its own browser: the shared one treats any error page as a failed test.
  test("silent database: 'Something Went Wrong', never ₹0; silent login: still logged in; both recover", async ({ browser }) => {
    const who = newPerson("Quiet " + uid());
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${who.auth}'`);
    const context = await browser.newContext({ ...(test.info().project.use as object) });
    await context.addInitScript(() => { sessionStorage.setItem("cs-splash-seen", "1"); localStorage.setItem("cs-tour-done", "1"); });
    const session = { access_token: tokenFor(who), refresh_token: "e2e", token_type: "bearer", expires_in: 31536000, expires_at: 4102444800,
      user: { id: who.auth, aud: "authenticated", role: "authenticated" } };
    await context.addCookies([{ name: "sb-localhost-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
    const page = await context.newPage();
    await page.goto("/dashboard");
    await expect(page.getByText("No teams yet")).toBeVisible();

    signal("postgrest", "STOP");
    await page.goto("/dashboard", { timeout: 40_000 });
    await expect(page.getByRole("heading", { name: "Something Went Wrong" })).toBeVisible();
    await expect(page.getByText("No teams yet")).toHaveCount(0);
    await expect(page.getByText("You owe nothing")).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe("/dashboard");
    signal("postgrest", "CONT");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("No teams yet")).toBeVisible({ timeout: 20_000 });

    signal("gateway", "STOP");
    const res = await page.goto("/teams", { timeout: 40_000 });
    expect(res?.status()).toBe(503);
    await expect(page.getByRole("heading", { name: "That Took Too Long" })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/teams");
    expect((await context.cookies()).some((c) => c.name === "sb-localhost-auth-token" && c.value)).toBe(true);
    signal("gateway", "CONT");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { name: "Teams", exact: true })).toBeVisible({ timeout: 20_000 });
    await context.close();
  });
});
