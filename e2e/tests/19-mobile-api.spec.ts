import { expect, newPerson, sql, sqlValue, test, tokenFor, uid } from "./helpers";
import { ANON_KEY } from "../stack/keys.mjs";

// The mobile app's API (M1a): /api/v1 routes take the app's Supabase login as
// "Authorization: Bearer <token>", never cookies, and answer in JSON.
const APP_HEADER = { "x-cricsplit-app": "0.1.0 (android)" };

test.describe("mobile app API", () => {
  test("no login, a garbled one or the public key: 401, never a redirect to /login", async ({ request }) => {
    for (const authorization of [undefined, "Bearer nonsense", "Bearer a.b.c", `Bearer ${ANON_KEY}`]) {
      const res = await request.get("/api/v1/me", {
        headers: { ...APP_HEADER, ...(authorization ? { authorization } : {}) }, maxRedirects: 0,
      });
      expect(res.status(), String(authorization)).toBe(401);
      expect(await res.json()).toEqual({ error: "Please log in again." });
    }
  });

  test("with a player's login: who he is", async ({ request }) => {
    const res = await request.get("/api/v1/me", { headers: { ...APP_HEADER, authorization: `Bearer ${tokenFor("rahul")}` } });
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("no-store");
    const id = sqlValue("select id from public.profiles where auth_user_id = 'a0000000-0000-0000-0000-000000000003'");
    expect(await res.json()).toEqual({ playerId: id });
  });

  test("saving the profile: same checks and messages as the website", async ({ request }) => {
    const p = newPerson(`App Player ${uid()}`);
    const headers = { ...APP_HEADER, authorization: `Bearer ${tokenFor(p)}` };

    const bad = await request.post("/api/v1/profile", { headers, data: { fullName: "Asha", upiId: "not-a-upi" } });
    expect(bad.status()).toBe(400);
    expect(await bad.json()).toEqual({ error: "That UPI ID doesn't look right. It should look like name@okaxis." });

    const noName = await request.post("/api/v1/profile", { headers, data: { fullName: "  " } });
    expect(await noName.json()).toEqual({ error: "Enter your name (up to 80 characters)." });

    const types = await request.post("/api/v1/profile", { headers, data: { fullName: "Asha", playerTypes: ["captain"] } });
    expect(await types.json()).toEqual({ error: "Pick from the player types shown." });

    const notJson = await request.post("/api/v1/profile", { headers: { ...headers, "content-type": "application/json" }, data: "[1,2]" });
    expect(notJson.status()).toBe(400);

    const ok = await request.post("/api/v1/profile", { headers, data: { fullName: "Asha Verma", playerTypes: ["bowler"] } });
    expect(ok.status()).toBe(200);
    expect(await ok.json()).toEqual({ ok: true });
    expect(sql(`select full_name, array_to_string(player_types, ',') from public.profiles where auth_user_id = '${p.auth}'`))
      .toBe("Asha Verma\tbowler");
  });

  test("admin sets the app versions; anyone can read them", async ({ as, request }) => {
    const admin = await as("admin");
    await admin.goto("/admin");
    const android = admin.getByRole("list", { name: "Mobile app versions" }).getByRole("listitem").first();
    await android.getByLabel("Oldest allowed").fill("2.0.0");
    await android.getByLabel("Latest").fill("1.0.0");
    await android.getByRole("button", { name: "Save Android" }).click();
    await expect(android.getByText("The oldest allowed version can't be newer than the latest version.")).toBeVisible();
    // The form starts again from the saved values after a refused save.
    await android.getByLabel("Oldest allowed").fill("2.0.0");
    await android.getByLabel("Latest").fill("2.1.0");
    await android.getByLabel("Update link (optional)").fill("https://expo.dev/artifacts/eas/e2e.apk");
    await android.getByRole("button", { name: "Save Android" }).click();
    await expect(android.getByText("Saved. Apps check this when they start.")).toBeVisible();

    // Logged out, the way the app reads it when it starts.
    const res = await request.get("http://localhost:54321/rest/v1/app_config?select=platform,min_supported_version,latest_version,update_url&platform=eq.android",
      { headers: { apikey: ANON_KEY, authorization: `Bearer ${ANON_KEY}` } });
    expect(await res.json()).toEqual([
      { platform: "android", min_supported_version: "2.0.0", latest_version: "2.1.0", update_url: "https://expo.dev/artifacts/eas/e2e.apk" },
    ]);
    await admin.goto("/admin/activity");
    await expect(admin.getByText("Admin set the Android app versions (oldest allowed 2.0.0, latest 2.1.0)")).toBeVisible();
    sql("update public.app_config set min_supported_version = '0.0.0', latest_version = '0.0.0', update_url = null where platform = 'android'");
  });
});
