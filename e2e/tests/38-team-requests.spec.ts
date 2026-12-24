import { expect, newPerson, sql, sqlValue, test, uid } from "./helpers";

// W30 (20 Dec 2026): with "Anyone can start a team" off, people ask and the admin answers.
const setSwitch = (key: string, on: boolean) => sql(`update app_settings set on_value = ${on} where key = '${key}'`);
const ready = (auth: string) => sql(`update profiles set history_consent_at = now() where auth_user_id = '${auth}'`);

test.describe("Team requests", () => {
  test.beforeEach(() => setSwitch("teams_open", false));
  test.afterEach(() => setSwitch("teams_open", true));

  test("ask, not yet, approved, start the team: one approval, one team", async ({ as }) => {
    const tag = uid();
    const cap = newPerson("Asker " + tag);
    ready(cap.auth);
    const name = "Asked XI " + tag;
    const page = await as(cap);
    await page.goto("/teams");
    await page.getByRole("link", { name: "Start a team" }).first().click();
    await page.getByLabel("Team name").fill(name);
    await page.getByLabel("City").fill("New Delhi");
    await page.getByLabel("Roughly how many players?").fill("15");
    await page.getByLabel("How did you hear about CricSplit?").selectOption("friend");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText("Request sent")).toBeVisible();

    const admin = await as("admin");
    await admin.goto("/notifications");
    await expect(admin.getByText(new RegExp(`wants to start ${name}`)).first()).toBeVisible();
    await admin.goto("/admin");
    await admin.getByRole("link", { name: new RegExp(`Wants to start ${name}`) }).click();
    const card = admin.locator("[data-team-request]").filter({ hasText: name });
    await expect(card).toContainText("New Delhi, about 15 players. Heard from: A friend or teammate.");
    await expect(card).not.toContainText(cap.phone.slice(-10));
    await card.getByRole("button", { name: "Not yet" }).click();
    await expect(card).toHaveCount(0);

    await page.reload();
    await expect(page.getByText("You're on our list")).toBeVisible();

    await admin.goto("/admin/team-requests?filter=list");
    await card.getByRole("button", { name: "Approve" }).click();
    await expect(card).toHaveCount(0);

    await page.reload();
    await expect(page.getByText(/Your request was approved/)).toBeVisible();
    await expect(page.getByLabel("Team name")).toHaveValue(name);
    await page.getByRole("button", { name: "Create team" }).click();
    await page.waitForURL(/\/teams\/[0-9a-f-]{36}\/players/);
    await page.goto("/teams/new");
    await expect(page.getByRole("button", { name: "Create team" })).toHaveCount(0);

    // Both answers went out (WhatsApp isn't set up here, so it's logged as skipped).
    const me = sqlValue(`select id from profiles where auth_user_id = '${cap.auth}'`);
    expect(sqlValue(`select string_agg(distinct template, ',' order by template) from message_log where player_id = '${me}' and template like 'team_request%'`))
      .toBe("team_request_approved,team_request_waitlisted");
    await page.goto("/notifications");
    await expect(page.getByText(`You can start ${name}`)).toBeVisible();
  });

  test("declined with a reason, and the same name is flagged", async ({ as }) => {
    const tag = uid();
    const cap = newPerson("Twin " + tag);
    ready(cap.auth);
    const name = "Twin XI " + tag;
    const kabir = sqlValue(`select id from profiles where full_name like 'Kabir%' limit 1`);
    sql(`alter table teams disable trigger guard_new_team; insert into teams (name, captain_id, created_by) values ('${name.toUpperCase()}', '${kabir}', '${kabir}'); alter table teams enable trigger guard_new_team`);
    const page = await as(cap);
    await page.goto("/teams/new");
    await page.getByLabel("Team name").fill(name);
    await page.getByLabel("City").fill("Pune");
    await page.getByLabel("Roughly how many players?").fill("12");
    await page.getByLabel("How did you hear about CricSplit?").selectOption("search");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText("Request sent")).toBeVisible();

    const admin = await as("admin");
    await admin.goto("/admin/team-requests");
    const card = admin.locator("[data-team-request]").filter({ hasText: name });
    await expect(card.getByText(/already exists/)).toBeVisible();
    await card.getByText("Decline…").click();
    await card.getByLabel(/^Reason/).selectOption("other");
    await card.getByRole("button", { name: "Decline" }).click();
    await expect(card.getByText(/Write the reason in the note/)).toBeVisible();
    await card.getByLabel(/^Reason/).selectOption("exists");
    await card.getByRole("button", { name: "Decline" }).click();
    await expect(card).toHaveCount(0);

    await page.reload();
    await expect(page.getByText("Your last request wasn't approved")).toBeVisible();
    await expect(page.getByText(/Ask your captain to add you/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Send request" })).toBeVisible();
    await admin.goto("/admin/activity");
    await expect(admin.getByText(`Admin declined a request to start “${name}”`).first()).toBeVisible();
  });

  test("the limit set in Admin shows on the form and is checked, at once", async ({ as }) => {
    const tag = uid();
    const cap = newPerson("Limit " + tag);
    ready(cap.auth);
    const name = "Limit XI " + tag;
    const page = await as(cap);
    await page.goto("/teams/new");
    await expect(page.getByText("A team can have up to 30 players for now.")).toBeVisible();
    await page.getByLabel("Team name").fill(name);
    await page.getByLabel("City").fill("Pune");
    await page.getByLabel("Roughly how many players?").fill("35");
    await page.getByLabel("How did you hear about CricSplit?").selectOption("search");
    await page.getByRole("button", { name: "Send request" }).click();
    // The note under the box, and the refusal.
    await expect(page.getByText(/up to 30 players/)).toHaveCount(2);
    await expect(page.getByText("Request sent")).toHaveCount(0);

    const admin = await as("admin");
    try {
      await admin.goto("/admin/switches");
      await admin.getByLabel("Players allowed per team").fill("36");
      await admin.getByRole("button", { name: "Save", exact: true }).click();
      await expect.poll(() => sqlValue("select value from app_numbers")).toBe("36");
      await page.getByRole("button", { name: "Send request" }).click();
      await expect(page.getByText("Request sent")).toBeVisible();

      // Lowered while it waits: the admin sees that it's over.
      await admin.goto("/admin/switches");
      await expect(admin.getByLabel("Players allowed per team")).toHaveValue("36");
      await admin.getByLabel("Players allowed per team").fill("30");
      await admin.getByRole("button", { name: "Save", exact: true }).click();
      await expect.poll(() => sqlValue("select value from app_numbers")).toBe("30");
      await admin.goto("/admin/team-requests");
      await expect(admin.locator("[data-team-request]").filter({ hasText: name }).getByText(/Asked for 35, the limit is 30/)).toBeVisible();
      await admin.goto("/admin/activity");
      await expect(admin.getByText("Admin set the players allowed per team to 36 (was 30)").first()).toBeVisible();
    } finally {
      sql("update app_numbers set value = 30");
    }
  });
});
