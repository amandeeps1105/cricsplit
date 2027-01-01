import type { Page } from "@playwright/test";
import { confirm, expect, makeTeam, newPerson, openFold, PEOPLE, press, rpc, sql, sqlValue, test, uid } from "./helpers";

/** Everything the browser received for a page: the HTML and the app data inside it. */
async function everythingSent(page: Page, path: string) {
  const res = await page.goto(path);
  return (await res?.text()) ?? "";
}
const realUpis = ["amandeep@okhdfc", "vikram@okaxis", "rahul@ybl", "kabir@oksbi", "neha@okicici"];
const fullPhones = ["919000000001", "919000000002", "919000000003", "919000000005", "919000000007", "9000000002", "9000000003", "9000000007"];
const officeXI = () => sqlValue("select id from teams where name = 'Office XI'");
const infosysMatch = () => sqlValue("select m.id from matches m join teams t on t.id = m.team_id where t.name = 'Office XI' and m.opponent = 'Infosys'");

test.describe("Privacy", () => {
  test("a player never receives teammates' phone numbers or UPI IDs, not even hidden in the page", async ({ as }) => {
    const page = await as("rahul");
    for (const path of [`/teams/${officeXI()}`, `/teams/${officeXI()}/players`, `/matches/${infosysMatch()}`, `/teams/${officeXI()}/pay`, "/dashboard"]) {
      const body = await everythingSent(page, path);
      for (const phone of fullPhones.filter((p) => !p.endsWith("03"))) expect(body, `${path} leaks ${phone}`).not.toContain(phone);
      // On the Pay screen the treasurer's real ID is inside the UPI payment link (the UPI app needs it); nobody else's.
      const allowed = path.endsWith("/pay") ? ["vikram@okaxis"] : [];
      for (const upi of realUpis.filter((u) => !allowed.includes(u))) expect(body, `${path} leaks ${upi}`).not.toContain(upi);
    }
    // ...and even there it's only in the link, never shown as text.
    await page.goto(`/teams/${officeXI()}/pay`);
    await expect(page.getByText("vikram@okaxis")).toHaveCount(0);
    await expect(page.getByText("vi••••@okaxis")).toBeVisible();
  });

  test("the admin sees phone numbers and UPI IDs only masked", async ({ as }) => {
    const page = await as("admin");
    for (const path of ["/admin", "/admin/players", `/admin/players?q=Rahul`, "/admin/players?filter=duplicates", "/admin/teams",
      `/admin/teams?team=${officeXI()}`, "/admin/matches", "/admin/activity"]) {
      const body = await everythingSent(page, path);
      for (const phone of fullPhones) expect(body, `${path} leaks ${phone}`).not.toContain(phone);
      for (const upi of realUpis) expect(body, `${path} leaks ${upi}`).not.toContain(upi);
    }
    await page.goto("/admin/players?q=Rahul");
    await expect(page.getByText(/\+91 •+ •\d{4}/).first()).toBeVisible();
  });

  test("people outside a team can't open its pages; players can't open the treasurer's page", async ({ as }) => {
    const olivia = await as("olivia");
    expect((await olivia.goto(`/teams/${officeXI()}`))?.status()).toBe(404);
    expect((await olivia.goto(`/matches/${infosysMatch()}`))?.status()).toBe(404);
    expect((await olivia.goto(`/teams/${officeXI()}/players`))?.status()).toBe(404);
    for (const path of ["/admin", "/admin/players", "/admin/teams", "/admin/matches", "/admin/activity"]) {
      expect((await olivia.goto(path))?.status(), path).toBe(404);
    }

    const rahul = await as("rahul");
    await rahul.goto(`/teams/${officeXI()}/payments`);
    await expect(rahul).toHaveURL(new RegExp(`/teams/${officeXI()}/pay$`));
  });

  test("the database refuses the same things if someone skips the app", async () => {
    // A player asking the database directly for phone numbers, UPI IDs or another team's data.
    await expect(rpc("rahul", "team_roster", { p_team: sqlValue("select id from teams where name = 'Weekend Warriors'") })).rejects.toThrow(/not in this team/i);
    const roster = await rpc<{ full_name: string; phone: string | null; upi_id: string | null }[]>("rahul", "team_roster", { p_team: officeXI() });
    for (const r of roster.filter((x) => x.full_name !== "Rahul Sharma" && !["Amandeep Singh", "Vikram Rao"].includes(x.full_name))) {
      expect(r.phone, `${r.full_name}'s phone`).toBeNull();
      expect(r.upi_id, `${r.full_name}'s UPI`).toBeNull();
    }
    const res = await fetch(`http://localhost:54321/rest/v1/profiles?select=phone,upi_enc`, {
      headers: { authorization: `Bearer ${(await import("./helpers")).tokenFor("rahul")}` },
    });
    expect([401, 403], "reading phone numbers straight from the table").toContain(res.status);
    await expect(rpc("rahul", "admin_teams")).rejects.toThrow(/admin/i);
    for (const fn of ["admin_overview", "admin_players", "admin_team_list", "admin_matches", "admin_attention", "admin_activity"]) {
      await expect(rpc("rahul", fn), fn).rejects.toThrow(/admin/i);
    }
    await expect(rpc("rahul", "write_off_dues", { p_team: officeXI(), p_player: sqlValue(`select id from profiles where full_name = 'Sunil Verma'`), p_reason: "x" })).rejects.toThrow(/captain/i);
  });
});

test.describe("Admin", () => {
  test("rename a team, change its captain and fix a player's name", async ({ as }) => {
    const { team } = await makeTeam("kabir", "Admin Team " + uid(), [{ name: "Neha Kapoor", phone: PEOPLE.neha.phone }, { name: "Typo Nmae", phone: "98444" + String(Date.now()).slice(-5) }]);
    const page = await as("admin");
    await page.goto(`/admin/teams?team=${team}#t-${team}`);
    const card = page.locator(`#t-${team}`);
    const name = "Renamed " + uid();
    await openFold(page, "Change Team Name");
    await card.getByLabel("Team name").fill(name);
    await card.getByRole("button", { name: "Save" }).click();
    await expect(card.getByText("Team renamed.")).toBeVisible();
    const nehaId = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.neha.auth}'`);
    await openFold(page, "Pick a New Captain");
    await card.getByLabel("Captain", { exact: true }).selectOption(nehaId);
    await press(page, "Change");
    await expect(card.getByText("Captain changed.")).toBeVisible();
    expect(sqlValue(`select name || '|' || (captain_id = '${nehaId}') from teams where id = '${team}'`)).toBe(`${name}|true`);

    await page.goto(`/admin/players?q=Typo+Nmae`);
    await page.getByRole("button", { name: /^Manage / }).first().click();
    await page.getByRole("link", { name: "Fix details" }).first().click();
    await page.getByLabel("Name", { exact: true }).fill("Typo Name");
    await press(page, "Save");
    await expect(page.getByText("Saved.")).toBeVisible();
    expect(sqlValue(`select count(*) from profiles where full_name = 'Typo Name'`)).not.toBe("0");
  });

  test("merge a captain-added duplicate into the real account", async ({ as }) => {
    const tag = uid();
    const real = newPerson("Merge Person " + tag);
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${real.auth}'`);
    await makeTeam("kabir", "Dup Team " + tag, [{ name: "Merge Person " + tag, phone: "98555" + String(Date.now()).slice(-5) }]);
    const page = await as("admin");
    await page.goto(`/admin/players?q=Merge+Person+${tag}`);
    const rows = () => page.locator("li[data-player]").filter({ hasText: "Merge Person " + tag });
    const keepRow = rows().filter({ hasNotText: "Not verified" }).first();
    await keepRow.getByRole("button", { name: /^Manage / }).click();
    await keepRow.getByRole("link", { name: "Merge: Keep This One" }).click();
    // Once a pick is made, every other row shows its button; the second pick must build on the first.
    await expect(page).toHaveURL(/keep=/);
    const dupRow = rows().filter({ hasText: "Not verified" }).first();
    await dupRow.getByRole("link", { name: "Merge this one" }).click();
    await confirm(page, "Merge accounts", "Merge");
    await expect(page.getByText("Merged. Everything is now on this player.")).toBeVisible();
    expect(sqlValue(`select count(*) from profiles where full_name = 'Merge Person ${tag}'`)).toBe("1");
    expect(sqlValue(`select count(*) from team_members tm join teams t on t.id = tm.team_id join profiles p on p.id = tm.player_id
      where t.name = 'Dup Team ${tag}' and p.auth_user_id = '${real.auth}'`)).toBe("1");
  });

  test("delete a player's account on request, and delete a test team", async ({ as }) => {
    const tag = uid();
    const leaver = newPerson("Email Leaver " + tag);
    const { team } = await makeTeam("kabir", "Junk Team " + tag);
    const page = await as("admin");
    await page.goto(`/admin/players?q=Email+Leaver+${tag}`);
    await page.getByRole("button", { name: /^Manage / }).first().click();
    await confirm(page, "Delete Account", "Delete");
    await expect.poll(() => sqlValue(`select count(*) from auth.users where id = '${leaver.auth}'`)).toBe("0");

    // His number is held for 30 days; the admin can free it sooner (owner, 1 Jan 2027).
    const held = () => sqlValue(`select count(*) from held_numbers where fingerprint = phone_fingerprint('${leaver.phone}') and until > now()`);
    expect(held()).toBe("1");
    await page.goto("/admin/players?filter=deleted");
    await page.getByLabel("Mobile number").fill(leaver.phone.slice(2));
    await press(page, "Free This Number");
    await expect(page.getByText("Freed. This number can sign up again now.")).toBeVisible();
    expect(held()).toBe("0");
    await page.getByLabel("Mobile number").fill(leaver.phone.slice(2));
    await press(page, "Free This Number");
    await expect(page.getByText("there's nothing to free")).toBeVisible();

    await page.goto(`/admin/teams?team=${team}#t-${team}`);
    await openFold(page, "Delete Team");
    await confirm(page, "Delete this team", "Delete for good");
    await expect(page).toHaveURL(/\/admin\/teams\?deleted=1/);
    await expect(page.getByText("Team deleted.")).toBeVisible();
    expect(sqlValue(`select count(*) from teams where id = '${team}'`)).toBe("0");
  });
});

test.describe("Admin dashboard", () => {
  test("the overview shows the same numbers as the database", async ({ as }) => {
    const page = await as("admin");
    await page.goto("/admin");
    const card = (label: string) => page.locator("main").locator("a, div").filter({ has: page.getByText(label, { exact: true }) }).last();
    const registered = sqlValue("select count(*) from profiles where auth_user_id is not null and deleted_at is null");
    const everyone = sqlValue("select count(*) from profiles where deleted_at is null");
    const teams = sqlValue("select count(*) from teams where closed_at is null");
    const matches = sqlValue("select count(*) from matches");
    const drafts = sqlValue("select count(*) from matches where status = 'draft'");
    await expect(card("Players")).toContainText(everyone);
    await expect(card("Players")).toContainText(`${registered} verified`);
    await expect(card("Teams")).toContainText(teams);
    await expect(card("Matches")).toContainText(matches);
    await expect(card("Matches")).toContainText(new RegExp(`${drafts} drafts?,`));
    await expect(page.getByRole("heading", { name: "Money" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^(Needs Attention|All Clear)$/ })).toBeVisible();
  });

  test("an old draft shows in Needs attention and under Old drafts", async ({ as }) => {
    const tag = uid();
    const { team } = await makeTeam("kabir", "Late Team " + tag);
    const me = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.kabir.auth}'`);
    const match = await rpc<string>("kabir", "create_match", { p_team: team, p_match_date: "2026-11-01", p_opponent: "Slowcoaches " + tag, p_venue: "Test Ground", p_players: [me] });
    sql(`update matches set created_at = now() - interval '9 days' where id = '${match}'`);

    const page = await as("admin");
    await page.goto("/admin");
    const item = page.getByRole("link").filter({ hasText: "Slowcoaches " + tag });
    await expect(item).toContainText("Draft match not finalized for over 7 days");
    await item.click();
    await expect(page).toHaveURL(new RegExp(`/matches/${match}`));

    await page.goto("/admin/matches?status=old_drafts");
    await expect(page.getByRole("link").filter({ hasText: "Slowcoaches " + tag })).toContainText("Old draft");
    await page.goto("/admin/matches?status=finalized");
    await expect(page.getByText("Slowcoaches " + tag)).toHaveCount(0);
    await page.goto(`/admin/matches?team=${team}`);
    await expect(page.getByRole("link", { name: /Show every team/ })).toContainText("Late Team " + tag);
  });

  test("player filters: status, Form and search", async ({ as }) => {
    const page = await as("admin");
    await page.goto("/admin/players");
    await page.getByRole("group", { name: "Status" }).getByRole("link", { name: "Not verified" }).click();
    await expect(page).toHaveURL(/filter=not_registered/);
    const rows = page.locator("li[data-player]");
    await expect(rows.first()).toBeVisible();
    await expect(rows.filter({ hasNotText: "Not verified" })).toHaveCount(0);

    await page.getByLabel("Form", { exact: true }).selectOption("New, no history");
    await expect(page).toHaveURL(/filter=not_registered/);
    await expect(page).toHaveURL(/grade=unrated/);

    await page.goto("/admin/players");
    await page.getByRole("searchbox", { name: "Search by name or number" }).fill("Kabir");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(rows.filter({ hasText: "Kabir Mehta" })).toHaveCount(1);
  });

  test("activity reads as plain sentences and keeps the stored data on the server", async ({ as }) => {
    const { team } = await makeTeam("kabir", "Log Team " + uid());
    const page = await as("admin");
    const newName = "Logged " + uid();
    await rpc("admin", "admin_rename_team", { p_team: team, p_name: newName });
    const body = (await (await page.goto(`/admin/activity?team=${team}`))?.text()) ?? "";
    await expect(page.getByText(`Admin renamed the team to “${newName}”`)).toBeVisible();
    await expect(page.getByText(`Created the team`).first()).toBeVisible();
    for (const raw of ["captain_id", "upi_enc", "\"before\"", "auth_user_id"]) expect(body, `activity sends ${raw}`).not.toContain(raw);
  });
});

test.describe("App switches", () => {
  test("while switched off, only the admin can start teams and add matches", async ({ as }) => {
    const { team } = await makeTeam("kabir", "Switch Team " + uid());
    try {
      const admin = await as("admin");
      await admin.goto("/admin/switches");
      for (const name of ["Anyone can start a team", "Captains can add matches"]) {
        const sw = admin.getByRole("switch", { name });
        await expect(sw).toHaveAttribute("aria-checked", "true");
        await sw.click();
        await expect(sw).toHaveAttribute("aria-checked", "false");
      }
      expect(sqlValue("select count(*) from app_settings where on_value and key in ('teams_open', 'matches_open')")).toBe("0");

      // A captain can't, and the screens say why.
      const kabir = await as("kabir");
      await kabir.goto("/teams");
      await expect(kabir.getByRole("link", { name: /New Team/i })).toHaveCount(0);
      await kabir.goto("/teams/new");
      // W30: he can only ask (38-team-requests.spec.ts), never create one.
      await expect(kabir.getByRole("button", { name: "Send request" })).toBeVisible();
      await expect(kabir.getByRole("button", { name: "Create team" })).toHaveCount(0);
      await kabir.goto(`/teams/${team}`);
      await expect(kabir.getByTestId("team-actions").getByRole("link", { name: /New match/i })).toHaveCount(0);
      await expect(kabir.getByTestId("team-actions").getByRole("button", { name: /New match/i })).toHaveCount(0);
      await kabir.goto(`/teams/${team}/matches/new`);
      await expect(kabir.getByText("New matches are paused for now")).toBeVisible();
      await expect(rpc("kabir", "create_team", { p_name: "Sneaky" })).rejects.toThrow(/New teams start by request/);

      // The admin still can.
      await admin.goto("/teams/new");
      await expect(admin.getByLabel("Team name")).toBeVisible();

      // Switch back on from the admin page.
      await admin.goto("/admin/switches");
      for (const name of ["Anyone can start a team", "Captains can add matches"]) await admin.getByRole("switch", { name }).click();
      await expect(admin.getByRole("switch", { name: "Captains can add matches" })).toHaveAttribute("aria-checked", "true");
      await kabir.goto("/teams/new");
      await expect(kabir.getByLabel("Team name")).toBeVisible();
    } finally {
      sql("update app_settings set on_value = true where key <> 'one_team_only'");
    }
  });
  test("paying in advance: the admin can switch it off, and the database then refuses extra money (11 Dec 2026)", async ({ as }) => {
    const { team, ids } = await makeTeam("kabir", "Advance Team " + uid(), [{ name: "Adv Player", phone: "98765" + String(Date.now()).slice(-5) }]);
    const player = Object.values(ids)[0];
    try {
      const admin = await as("admin");
      await admin.goto("/admin/switches");
      await expect(admin.getByRole("switch", { name: "Captains can reverse payments" })).toBeVisible();
      const sw = admin.getByRole("switch", { name: "Players can pay in advance" });
      await expect(sw).toHaveAttribute("aria-checked", "true"); // the test stack switches everything on
      await sw.click();
      await expect(sw).toHaveAttribute("aria-checked", "false");
      await expect(admin.getByText("Off: nobody can pay or be recorded for more than they owe right now.")).toBeVisible();
      expect(sqlValue("select on_value from app_settings where key = 'advance_open'")).toBe("f");
      await expect(rpc("kabir", "record_payment", {
        p_team: team, p_player: player, p_amount_paise: 10000, p_direction: "in", p_method: "cash", p_paid_at: new Date().toISOString(),
      })).rejects.toThrow(/doesn't owe anything right now\. Advance payments are switched off/);
      await sw.click();
      await expect(sw).toHaveAttribute("aria-checked", "true");
    } finally {
      sql("update app_settings set on_value = true where key = 'advance_open'");
    }
  });
});
