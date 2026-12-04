import type { Page } from "@playwright/test";
import { emailsTo, expect, makeTeam, newPerson, press, rpc, sql, sqlValue, test, uid } from "./helpers";

/** A player with a confirmed email (standing notices go by email). */
function withEmail(name: string) {
  const p = newPerson(name);
  const email = `${uid()}@cricsplit.test`;
  sql(`update auth.users set created_at = now() - interval '60 days', email = '${email}', email_confirmed_at = now() where id = '${p.auth}';
       update profiles set history_consent_at = now() where auth_user_id = '${p.auth}'`);
  return { ...p, email };
}

async function logIn(page: Page, phone: string) {
  await page.goto("/login");
  await page.getByLabel("Mobile number").fill(phone.slice(2));
  await press(page, "Send code on WhatsApp");
  await page.getByPlaceholder("••••••").fill("123456");
  await press(page, "Log in");
}

/** Admin → Players, find him, open "Warn, hold or ban". */
async function openStanding(admin: Page, name: string) {
  await admin.goto(`/admin/players?q=${encodeURIComponent(name)}`);
  await admin.getByLabel(`Manage ${name}`).click();
  await admin.getByRole("link", { name: "Warn, hold or ban" }).click();
  await expect(admin.getByTestId("standing-panel")).toBeVisible();
}

const LABEL = { warn: "Warning", hold: "Hold, 14 days", ban: "Ban" } as const;

async function decide(admin: Page, what: "warn" | "hold" | "ban", reason: string) {
  const panel = admin.getByTestId("standing-panel");
  await panel.getByLabel("What").selectOption(what);
  await panel.getByLabel(/^Reason/).fill(reason);
  await panel.getByRole("button", { name: "Continue" }).click();
  await press(admin, "Yes, do it");
  // The history shows it at once (and the form starts fresh for the next decision).
  await expect(panel.getByRole("list", { name: "History" }).getByText(reason)).toBeVisible();
  await expect(panel.getByRole("list", { name: "History" }).getByText(LABEL[what], { exact: true })).toBeVisible();
}

test.describe("Security round, group 3a: warnings, holds and bans", () => {
  test("a 14-day hold: the treasurer takes over, the strip explains, paying still works, lift ends it", async ({ as }) => {
    const cap = withEmail(`Hold Captain ${uid()}`);
    const tre = newPerson(`Hold Treasurer ${uid()}`);
    const { team, ids } = await makeTeam(cap, "Hold XI " + uid(), [{ name: tre.name, phone: tre.phone }]);
    // A treasurer needs a UPI ID (4 Dec 2026).
    await rpc(tre, "update_my_profile", { p_full_name: tre.name, p_upi_id: "holdtre@okaxis" });
    await rpc(cap, "set_treasurer", { p_team: team, p_player: ids[tre.name] });

    const admin = await as("admin");
    await openStanding(admin, cap.name);
    await decide(admin, "warn", "First warning for rude messages");
    await expect.poll(async () => (await emailsTo(cap.email)).map((e) => e.subject)).toContain("A warning on your CricSplit account");

    await decide(admin, "hold", "Added fake players to the team");
    await expect.poll(async () => (await emailsTo(cap.email)).map((e) => e.subject)).toContain("Your CricSplit account is on hold");
    const mail = (await emailsTo(cap.email)).find((e) => e.subject === "Your CricSplit account is on hold")!;
    expect(mail.text).toContain("The reason: Added fake players to the team");
    expect(sqlValue(`select captain_id from teams where id = '${team}'`)).toBe(ids[tre.name]);

    // His screens say so; the database refuses anything but paying.
    const page = await as(cap);
    await page.goto("/dashboard");
    await expect(page.getByTestId("hold-strip")).toContainText(/on hold until .* pay what you owe/);
    await expect(rpc(cap, "create_team", { p_name: "Escape " + uid() })).rejects.toThrow(/on hold until/);
    expect(await rpc(cap, "claim_payment", { p_team: team, p_amount_paise: 50000, p_method: "cash", p_app: null, p_utr: null })).toBeTruthy();
    await page.goto("/notifications");
    await expect(page.getByRole("link", { name: /Your account is on hold until/ })).toBeVisible();

    // The admin's list shows him; then the hold is lifted.
    await admin.goto("/admin/players?filter=standing");
    await expect(admin.locator(`[data-standing]`, { hasText: cap.name }).getByText(/On hold until/)).toBeVisible();
    await openStanding(admin, cap.name);
    await admin.getByTestId("standing-panel").getByLabel(/^Note/).fill("Appeal by email accepted");
    await admin.getByRole("button", { name: "Lift the hold" }).click();
    await press(admin, "Lift");
    await expect(admin.getByRole("list", { name: "History" }).getByText("Hold lifted", { exact: true })).toBeVisible();
    await expect.poll(async () => (await emailsTo(cap.email)).map((e) => e.subject))
      .toContain("The hold on your CricSplit account has been lifted");
    expect(await rpc(cap, "create_team", { p_name: "Back " + uid() })).toBeTruthy();
  });

  test("a ban ends his logins and simply logs him out (no redirect loop)", async ({ as }) => {
    const p = withEmail(`Ban Player ${uid()}`);
    const page = await as(null);
    await logIn(page, p.phone);
    await expect(page).toHaveURL(/\/dashboard/);

    const admin = await as("admin");
    await openStanding(admin, p.name);
    await decide(admin, "ban", "Fake payment references three times");
    expect(sqlValue(`select count(*) from auth.sessions where user_id = '${p.auth}'`)).toBe("0");
    await expect.poll(async () => (await emailsTo(p.email)).map((e) => e.subject)).toContain("Your CricSplit account has been banned");

    await page.goto("/teams");
    await expect(page).toHaveURL(/\/login/);
    expect((await page.context().cookies()).filter((c) => /^sb-.+-auth-token/.test(c.name))).toEqual([]);
    await page.reload();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByLabel("Mobile number")).toBeVisible();

    await admin.goto("/admin/players?filter=standing");
    await expect(admin.locator(`[data-standing]`, { hasText: p.name }).getByText("Banned")).toBeVisible();
  });
});
