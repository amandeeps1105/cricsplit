import { createHmac } from "node:crypto";
import { expect, makeTeam, newPerson, PEOPLE, sql, sqlValue, test, uid } from "./helpers";

/** Section Q (3 Dec 2026): Last seen, its admin switch, and WhatsApp delivery ticks on Admin → Messages. */

const signedWebhook = (body: string) => fetch("http://localhost:3100/api/whatsapp/webhook", {
  method: "POST", body,
  headers: { "x-hub-signature-256": "sha256=" + createHmac("sha256", "e2e-only-app-secret").update(body).digest("hex") },
});

test.describe("Last seen", () => {
  test("opening CricSplit records it; captains see it on their squad only while the admin's switch is on", async ({ as }) => {
    const cap = newPerson("Seen Cap " + uid());
    const player = newPerson("Seen Player " + uid());
    const { team } = await makeTeam(cap, "Seen XI " + uid(), [{ name: player.name, phone: player.phone }]);
    const playerId = sqlValue(`select id from profiles where auth_user_id = '${player.auth}'`);
    try {
      sql("update app_settings set on_value = false where key = 'last_seen_captains'");

      // The player opens CricSplit: his last seen is saved (after the page, at most once an hour).
      const p = await as(player);
      await p.goto("/dashboard");
      await expect.poll(() => sqlValue(`select last_seen_at is not null from profiles where id = '${playerId}'`)).toBe("t");
      sql(`update profiles set last_seen_at = now() - interval '3 days' where id = '${playerId}'`);
      await p.goto("/dashboard");
      // Same browser within the hour: not written again.
      expect(sqlValue(`select last_seen_at < now() - interval '2 days' from profiles where id = '${playerId}'`)).toBe("t");

      // Switch off: the captain sees nothing; the Privacy page doesn't mention it.
      const c = await as(cap);
      await c.goto(`/teams/${team}/players`);
      const card = c.getByRole("listitem").filter({ hasText: player.name });
      await expect(card).toBeVisible();
      await expect(card.getByTestId("last-seen")).toHaveCount(0);
      await c.goto("/privacy");
      await expect(c.getByText("can see when you last opened CricSplit")).toHaveCount(0);

      // The admin switches it on.
      const admin = await as("admin");
      await admin.goto("/admin");
      const sw = admin.getByRole("switch", { name: "Captains and treasurers can see Last seen" });
      await expect(sw).toHaveAttribute("aria-checked", "false");
      await sw.click();
      await expect(sw).toHaveAttribute("aria-checked", "true");

      // Now the captain sees it on his own squad's card; the player never does.
      await c.goto(`/teams/${team}/players`);
      await expect(c.getByRole("listitem").filter({ hasText: player.name }).getByTestId("last-seen")).toHaveText("Last seen 3 days ago");
      await p.goto(`/teams/${team}/players`);
      await expect(p.getByTestId("last-seen")).toHaveCount(0);
      await c.goto("/privacy");
      await expect(c.getByText("can see when you last opened CricSplit")).toBeVisible();

      // Admin → Players: last seen per player, and the sort.
      await admin.goto(`/admin/players?q=${encodeURIComponent(player.name)}`);
      await expect(admin.getByRole("listitem").filter({ hasText: player.name }).getByText(/Last seen 3 days ago/)).toBeVisible();
      await admin.getByRole("link", { name: "Longest away" }).click();
      await expect(admin).toHaveURL(/sort=away/);

      // Off again: gone.
      await admin.goto("/admin");
      await sw.click();
      await expect(sw).toHaveAttribute("aria-checked", "false");
      await c.goto(`/teams/${team}/players`);
      await expect(c.getByRole("listitem").filter({ hasText: player.name })).toBeVisible();
      await expect(c.getByTestId("last-seen")).toHaveCount(0);
    } finally {
      sql("update app_settings set on_value = true where key = 'last_seen_captains'");
    }
  });
});

test.describe("Delivery ticks", () => {
  test("WhatsApp's delivered and read reports show on Admin → Messages", async ({ as }) => {
    const tag = uid();
    const rahul = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.rahul.auth}'`);
    const team = sqlValue("select id from teams where name = 'Office XI'");
    const ids = { read: `wamid.read-${tag}`, delivered: `wamid.deliv-${tag}`, failed: `wamid.fail-${tag}` };
    for (const meta of Object.values(ids)) {
      sql(`insert into message_log (template, player_id, team_id, status, meta_id) values ('team_invite', '${rahul}', '${team}', 'sent', '${meta}')`);
    }
    const now = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({ entry: [{ changes: [{ value: { statuses: [
      { id: ids.delivered, status: "delivered", timestamp: String(now) },
      { id: ids.read, status: "delivered", timestamp: String(now) },
      { id: ids.read, status: "read", timestamp: String(now + 5) },
      { id: ids.failed, status: "failed", errors: [{ code: 131026 }] },
    ] } }] }] });
    expect((await signedWebhook(body)).status).toBe(200);
    expect(sqlValue(`select count(*) from message_log where meta_id = '${ids.read}' and read_at is not null and delivered_at is not null`)).toBe("1");
    expect(sqlValue(`select count(*) from message_log where meta_id = '${ids.delivered}' and delivered_at is not null and read_at is null`)).toBe("1");

    const admin = await as("admin");
    await admin.goto("/admin/messages");
    await expect(admin.getByTestId("message-totals")).toContainText(/Last 30 days: \d+ sent, \d+ delivered, \d+ read/);
    const list = admin.getByRole("list", { name: "WhatsApp messages" });
    await expect(list.getByText("Read", { exact: true }).first()).toBeVisible();
    await expect(list.getByText("Delivered", { exact: true }).first()).toBeVisible();
    await expect(list.getByText(/can't get WhatsApp messages/).first()).toBeVisible();
  });
});
