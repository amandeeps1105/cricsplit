import path from "node:path";
import { confirm, expect, makeTeam, newPerson, PEOPLE, press, rpc, sql, sqlValue, test, uid } from "./helpers";

const alert = (page: import("@playwright/test").Page) => page.locator("[role=alert]:not(#__next-route-announcer__)");
const playerRow = (page: import("@playwright/test").Page, name: string) =>
  page.locator("li").filter({ hasText: name }).first();
/** Open the ⋮ menu on a player's card (captain actions and Report live there). */
const openMenu = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("button", { name: `More options for ${name}` }).click();

test.describe("Teams", () => {
  test("a captain creates a team, adds players (sorted A–Z) and renames it", async ({ as }) => {
    const me = newPerson("New Captain");
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${me.auth}'`);
    const page = await as(me);
    const name = "Test XI " + uid();
    await page.goto("/teams/new");
    await page.getByLabel("Team name").fill(name);
    await press(page, "Create team");
    await expect(page).toHaveURL(/\/teams\/.+\/players\?new=1/);
    await expect(page.getByText("Your team is ready.")).toBeVisible();

    for (const [n, phone] of [["Zara Khan", "9811100001"], ["Anil Kumar", "9811100002"]]) {
      await page.getByLabel("Player name").fill(n);
      await page.getByLabel("Mobile number").fill(phone);
      await press(page, "Add to team");
      await expect(page.getByText(n, { exact: true })).toBeVisible();
    }
    // Empty number is refused with a clear message.
    await page.getByLabel("Player name").fill("No Number");
    await page.getByLabel("Mobile number").fill("12");
    await press(page, "Add to team");
    await expect(alert(page).first()).toBeVisible();

    const names = await page.locator("ul").first().locator("li p.truncate").allInnerTexts();
    const clean = names.map((n) => n.replace(" (you)", ""));
    expect(clean).toEqual([...clean].sort((a, b) => a.localeCompare(b)));
    // Verified (logged in with his WhatsApp code) shows a green tick in a circle; not verified, nothing.
    await expect(playerRow(page, "Zara Khan").getByRole("button", { name: "Verified" })).toHaveCount(0);
    await expect(playerRow(page, "Zara Khan").getByRole("link", { name: /Invite on WhatsApp/ })).toBeVisible();
    // The captain (you) has logged in, so his card is the one verified.
    const verified = page.getByRole("button", { name: "Verified" });
    await expect(verified).toHaveCount(1);
    await verified.click();
    await expect(page.getByRole("note")).toContainText("has logged in with his WhatsApp number");
    await expect(page.getByText(/not verified yet/)).toBeVisible();

    const renamed = name + " FC";
    await page.getByLabel("Team name").fill(renamed);
    await press(page, "Save");
    await expect(page.getByRole("heading", { name: renamed })).toBeVisible();
  });

  test("team logo: the captain uploads and crops it", async ({ as }) => {
    const { team } = await makeTeam("amandeep", "Logo Test " + uid());
    const page = await as("amandeep");
    await page.goto(`/teams/${team}/players`);
    await page.locator("#team-logo").setInputFiles(path.join(__dirname, "..", "fixtures", "photo.jpg"));
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: /^Use / }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 15_000 });
    await expect.poll(() => sqlValue(`select coalesce(logo_url, '') from teams where id = '${team}'`)).toContain("/team-logos/");
  });

  test("treasurer: appoint, see the label, and take the money back as captain", async ({ as }) => {
    const { team } = await makeTeam("amandeep", "Treasurer Test " + uid(), [{ name: "Neha Kapoor", phone: PEOPLE.neha.phone }]);
    const page = await as("amandeep");
    await page.goto(`/teams/${team}/players`);
    await expect(playerRow(page, "Amandeep Singh")).toContainText("Captain & Treasurer");
    await expect(playerRow(page, "Neha Kapoor").getByRole("button", { name: "Make treasurer" })).toBeHidden();
    await openMenu(page, "Neha Kapoor");
    await playerRow(page, "Neha Kapoor").getByRole("button", { name: "Make treasurer" }).click();
    await expect(playerRow(page, "Neha Kapoor")).toContainText("Treasurer", { timeout: 10_000 });
    await expect(playerRow(page, "Amandeep Singh")).not.toContainText("Captain & Treasurer");
    await page.getByRole("button", { name: "I'll handle the money myself" }).click();
    await press(page, "Yes, I'll do it");
    await expect(playerRow(page, "Amandeep Singh")).toContainText("Captain & Treasurer");
    expect(sqlValue(`select treasurer_id is null from teams where id = '${team}'`)).toBe("t");
  });

  test("captaincy can be handed over; the old captain loses captain controls", async ({ as }) => {
    const { team } = await makeTeam("amandeep", "Handover " + uid(), [{ name: "Olivia Dsouza", phone: PEOPLE.olivia.phone }]);
    const page = await as("amandeep");
    await page.goto(`/teams/${team}/players`);
    await openMenu(page, "Olivia Dsouza");
    await confirm(page, "Make captain", "Hand over");
    await expect(page.getByRole("button", { name: "Add to team" })).toHaveCount(0);
    expect(sqlValue(`select p.full_name from teams t join profiles p on p.id = t.captain_id where t.id = '${team}'`)).toBe("Olivia Dsouza");
  });

  test("Former players lists only people who left with history, folded, with what they owe", async ({ as }) => {
    const { team, ids } = await makeTeam("amandeep", "Remove Test " + uid(), [
      { name: "Temp Player", phone: "9822200" + String(Date.now() + Math.floor(Math.random() * 999)).slice(-3) },
      { name: "Played Once", phone: "9822300" + String(Date.now() + Math.floor(Math.random() * 999)).slice(-3) },
    ]);
    const page = await as("amandeep");
    await page.goto(`/teams/${team}/players`);
    // Never played or paid: gone without a trace.
    await openMenu(page, "Temp Player");
    await playerRow(page, "Temp Player").getByRole("button", { name: "Remove from team" }).click();
    await press(page, "Remove");
    await expect(playerRow(page, "Temp Player")).toHaveCount(0);
    await expect(page.getByText(/Former players/)).toHaveCount(0);

    // Played a match and still owes: listed, folded, with the amount.
    const me = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.amandeep.auth}'`);
    const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Once FC", p_venue: "Test Ground", p_players: [me, ids["Played Once"]] });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: m });
    await rpc("amandeep", "remove_player", { p_team: team, p_player: ids["Played Once"] });
    await page.reload();
    const list = page.getByRole("list", { name: "Former players" });
    await expect(list).toBeHidden();
    await page.getByText("Former players").click();
    await expect(list).toContainText("Played Once");
    await expect(list).toContainText("Played 1 match.");
    await expect(list).toContainText("Owes ₹300");
    await expect(list).not.toContainText("Temp Player");
  });

  test("an empty team can be deleted by its captain", async ({ as }) => {
    const name = "Delete Me " + uid();
    const { team } = await makeTeam("amandeep", name);
    const page = await as("amandeep");
    await page.goto(`/teams/${team}/players`);
    await confirm(page, "Delete team", "Delete for good");
    await expect(page).toHaveURL(/\/teams(\?deleted=1)?$/);
    expect(sqlValue(`select count(*) from teams where id = '${team}'`)).toBe("0");
  });

  test("a team with a draft match can't be closed; once settled it closes and reopens", async ({ as }) => {
    const { team, ids } = await makeTeam("amandeep", "Close Test " + uid(), [{ name: "Neha Kapoor", phone: PEOPLE.neha.phone }]);
    const me = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.amandeep.auth}'`);
    const today = new Date().toISOString().slice(0, 10);
    // History: a finalized match the captain played alone and paid for himself (so nobody owes anything).
    const done = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: today, p_opponent: "Past FC", p_venue: "Test Ground", p_players: [me] });
    await rpc("amandeep", "save_expense", { p_expense: null, p_match: done, p_amount_paise: 50000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
    await rpc("amandeep", "finalize_match", { p_match: done });
    const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: today, p_opponent: "Draft FC", p_venue: "Test Ground", p_players: [me, ids["Neha Kapoor"]] });
    const page = await as("amandeep");
    await page.goto(`/teams/${team}/players`);
    await expect(page.getByText("Before you can close it:")).toBeVisible();
    await expect(page.getByText(/draft match/)).toBeVisible();

    await rpc("amandeep", "delete_match", { p_match: m });
    await page.reload();
    await confirm(page, "Close team", "Close team");
    await expect(page.getByRole("button", { name: "Reopen team" })).toBeVisible();
    // A closed team takes no new players or matches.
    await expect(page.getByRole("button", { name: "Add to team" })).toHaveCount(0);
    await press(page, "Reopen team");
    await expect(page.getByRole("button", { name: "Close team" })).toBeVisible();
  });

  test("players don't get captain controls, and outsiders can't open a team", async ({ as }) => {
    const team = sqlValue("select id from teams where name = 'Office XI'");
    const rahul = await as("rahul");
    await rahul.goto(`/teams/${team}/players`);
    await expect(rahul.getByRole("heading", { name: "Office XI" })).toBeVisible();
    await expect(rahul.getByRole("button", { name: /Add to team|Remove from team|Make treasurer|Make captain/ })).toHaveCount(0);
    // A player's ⋮ menu holds only Report.
    const other = (await rahul.getByRole("button", { name: /^More options for / }).first().getAttribute("aria-label"))!;
    await rahul.getByRole("button", { name: other }).click();
    await expect(rahul.getByRole("link", { name: "Report", exact: true })).toBeVisible();
    await expect(rahul.getByRole("button", { name: /Remove from team|Make treasurer|Make captain/ })).toHaveCount(0);

    const olivia = await as("olivia");
    const res = await olivia.goto(`/teams/${team}`);
    expect(res?.status()).toBe(404);
  });
});
