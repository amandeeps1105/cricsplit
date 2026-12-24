import { createHmac } from "node:crypto";
import type { Page } from "@playwright/test";
import { emailsTo, expect, lastEmailCode, makeTeam, newPerson, openFold, press, rpc, sql, sqlValue, test, uid, fits } from "./helpers";

/** Someone who has used CricSplit for a while (alerts and checks skip brand-new sign-ups), with a confirmed email. */
function regular(name: string) {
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

test.describe("Security round, group 2: account safety", () => {
  test("one browser at a time: a newer login ends the older one; alerts by bell and email; log out everywhere", async ({ as }) => {
    const me = regular("Two Browsers");
    // (Setting up the email above put "An email was added" in his bell; start clean.)
    sql(`delete from notifications where player_id = (select id from profiles where auth_user_id = '${me.auth}')`);
    const first = await as(null);
    await logIn(first, me.phone);
    await expect(first).toHaveURL(/\/dashboard/);
    await expect.poll(async () => (await emailsTo(me.email)).filter((e) => e.subject === "New login to your CricSplit account").length).toBe(1);
    expect(sqlValue(`select count(*) from notifications n join profiles p on p.id = n.player_id
                     where p.auth_user_id = '${me.auth}' and n.title like 'New login:%'`)).toBe("1");
    // Only that one: no "An email was added" alongside it (fixed 27 Nov 2026).
    expect(sqlValue(`select count(*) from notifications n join profiles p on p.id = n.player_id
                     where p.auth_user_id = '${me.auth}'`)).toBe("1");

    const second = await as(null);
    await logIn(second, me.phone);
    await expect(second).toHaveURL(/\/dashboard/);

    // The first browser is out, with an explanation.
    await first.goto("/profile");
    if (process.env.E2E_SLOW === "1") {
      // On the slow-connection pass the ended login can be cleared a moment before or after this visit,
      // so it lands on either login page; what matters is that it's logged out.
      await expect(first).toHaveURL(/\/login\?(ended=1|next=)/);
    } else {
      await expect(first).toHaveURL(/\/login\?ended=1/);
      await expect(first.getByText(/You were logged out here/)).toBeVisible();
    }
    // Its login cookies are gone, so the login page stays put (no redirect loop).
    expect((await first.context().cookies()).filter((c) => /^sb-.+-auth-token/.test(c.name))).toEqual([]);
    await first.reload();
    await expect(first).toHaveURL(/\/login/);

    // Your logins: with only this login there's nothing to log out.
    await second.goto("/profile");
    await second.getByRole("link", { name: /Your Logins/ }).click();
    await expect(second.getByText("(this one)")).toBeVisible();
    await expect(second.getByRole("button", { name: /^Log out/ })).toHaveCount(0);
    // The app logs in too: now the button ends it, and this browser stays.
    const app = sqlValue(`insert into auth.sessions (user_id, user_agent) values ('${me.auth}', 'okhttp/4.12.0') returning id`);
    sql(`insert into session_logins (session_id, auth_user_id, kind) values ('${app}', '${me.auth}', 'app') on conflict (session_id) do update set kind = 'app'`);
    await second.reload();
    await press(second, "Log out the app");
    await press(second, "Yes, log out the app");
    await expect(second.getByText("Done. You're still logged in here.")).toBeVisible();
    await expect(second.getByRole("button", { name: /^Log out/ })).toHaveCount(0);
    expect(sqlValue(`select count(*) from auth.sessions where user_id = '${me.auth}'`)).toBe("1");
    await second.goto("/teams");
    await expect(second).toHaveURL(/\/teams$/);
  });

  test("a number unused for 6 months needs a code from its email before anything else", async ({ as }) => {
    const me = regular("Back After Months");
    sql(`insert into login_security (auth_user_id, last_active_at) values ('${me.auth}', now() - interval '7 months')
         on conflict (auth_user_id) do update set last_active_at = excluded.last_active_at`);
    const page = await as(null);
    await logIn(page, me.phone);
    await expect(page).toHaveURL(/\/email-check/);
    await expect(page.getByText(/hasn't been used on CricSplit for over 6 months/)).toBeVisible();
    await fits(page, "email-check");
    // Nothing else opens meanwhile.
    await page.goto("/teams");
    await expect(page).toHaveURL(/\/email-check/);
    await press(page, "Email me a code");
    await page.getByLabel(/Enter the code we emailed/).fill(await lastEmailCode(me.email));
    await press(page, "Confirm");
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test("adding players: Indian mobiles only, limits shown, 'Not on WhatsApp' for the captain", async ({ as }) => {
    const cap = newPerson("Limit Captain");
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${cap.auth}'`);
    const quiet = "97" + String(Date.now()).slice(-8);
    const { team, ids } = await makeTeam(cap, "Limits XI " + uid(), [{ name: "Quiet Player", phone: "91" + quiet }]);
    const page = await as(cap);
    await page.goto(`/teams/${team}/players`);
    await expect(page.getByText("2 of 30 places used", { exact: true })).toBeVisible();

    await openFold(page, "Add a Player");
    await page.getByLabel("Player name").fill("Fake Number");
    await page.getByLabel("Mobile number").fill("99999 99999");
    await press(page, "Add to team");
    await expect(page.getByText("That doesn't look like a real mobile number")).toBeVisible();
    await page.getByLabel("Player name").fill("Fake Number");
    await page.getByLabel("Mobile number").fill("51234 56789");
    await press(page, "Add to team");
    await expect(page.getByText(/valid mobile number/)).toBeVisible();

    // WhatsApp reports the invite never arrived (signed delivery report): the captain sees it.
    const meta = `wamid.e2e-${uid()}`;
    sql(`insert into message_log (template, player_id, team_id, status, sent_by, meta_id)
         values ('team_invite', '${ids["Quiet Player"]}', '${team}', 'sent', (select id from profiles where auth_user_id = '${cap.auth}'), '${meta}')`);
    const body = JSON.stringify({ entry: [{ changes: [{ value: { statuses: [{ id: meta, status: "failed", errors: [{ code: 131026 }] }] } }] }] });
    const unsigned = await fetch("http://localhost:3100/api/whatsapp/webhook", { method: "POST", body });
    expect(unsigned.status).toBe(401);
    const signed = await fetch("http://localhost:3100/api/whatsapp/webhook", {
      method: "POST", body,
      headers: { "x-hub-signature-256": "sha256=" + createHmac("sha256", "e2e-only-app-secret").update(body).digest("hex") },
    });
    expect(signed.status).toBe(200);
    await page.reload();
    const row = page.getByRole("listitem").filter({ hasText: "Quiet Player" });
    await expect(row.getByText("Not on WhatsApp")).toBeVisible();
    // The database says the same to the captain (players get nothing).
    expect(await rpc(cap, "team_roster", { p_team: team }).then((r) => (r as { full_name: string; whatsapp_ok: boolean }[])
      .find((x) => x.full_name === "Quiet Player")?.whatsapp_ok)).toBe(false);
  });
});
