import { expect, makeTeam, newPerson, openFold, rpc, sql, sqlValue, test, uid } from "./helpers";

/** Under Lights, group 6a (owner, 24 Dec 2026): New Match, Add a Cost, Ask Who's Playing and Start a Team. How they work is tested in 02, 03, 33, 35 and 38. */

const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);

/** A captain, two players called Rahul, and Neha. */
async function squad() {
  const tag = uid();
  const cap = newPerson("Look Cap " + tag);
  sql(`update profiles set history_consent_at = now() - interval '30 days' where auth_user_id = '${cap.auth}'`);
  const phone = (n: number) => "7" + n + String(Date.now()).slice(-8);
  const { team } = await makeTeam(cap, "Look XI " + tag, [
    { name: "Rahul Sharma", phone: phone(1) }, { name: "Rahul Verma", phone: phone(2) }, { name: "Neha Kapoor", phone: phone(3) },
  ]);
  const ids = Object.fromEntries(sql(`select p.full_name, p.id from team_members m join profiles p on p.id = m.player_id where m.team_id = '${team}'`)
    .split("\n").filter(Boolean).map((l) => l.split("\t"))) as Record<string, string>;
  return { cap, team, name: "Look XI " + tag, ids };
}

test.describe("Under Lights: New Match, Add a Cost, Ask, Start a Team", () => {
  // Owner, 28 Dec 2026: the back arrow went to Home, whichever screen he came from.
  test("Start a Team: the back arrow goes to Teams, or to the screen he came from", async ({ as }) => {
    const page = await as("amandeep");
    await page.goto("/teams");
    await page.getByRole("link", { name: "Start a New Team" }).click();
    await expect(page.getByRole("heading", { name: "Start a Team" })).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/teams$/);
    // Opened straight from a link: Teams.
    await page.goto("/teams/new");
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/teams$/);
  });

  test("New Match: the ticket follows what is typed, and two Rahuls can be told apart", async ({ as }) => {
    const { cap, team, name } = await squad();
    const page = await as(cap);
    await page.goto(`/teams/${team}/matches/new`);
    const ticket = page.getByTestId("match-ticket");
    await expect(ticket).toContainText(`${name} vs Opponent`);
    await expect(ticket).toContainText("Ground, 4 played");
    await page.getByLabel("Opponent").fill("Lions");
    await page.getByLabel("Ground", { exact: true }).fill("Sector 9");
    await page.getByLabel("Date", { exact: true }).fill("2026-11-29");
    await expect(ticket).toContainText(`${name} vs Lions`);
    await expect(ticket).toContainText(/Sun\s*29\s*Nov/);

    const faces = page.getByRole("list", { name: "Who played?" });
    await expect(faces).toContainText("Rahul S.");
    await expect(faces).toContainText("Rahul V.");
    await expect(faces).toContainText("Neha");
    // A screen reader hears the full name; the keyboard ticks too.
    const verma = faces.getByRole("checkbox", { name: "Rahul Verma" });
    await verma.focus();
    await page.keyboard.press("Space");
    await expect(verma).not.toBeChecked();
    await expect(ticket).toContainText("Sector 9, 3 played");
    await expect(page.getByTestId("who-played-count")).toHaveText("3");

    // Refused by the database (letters it doesn't allow): what was typed and ticked stays.
    await page.getByLabel("Opponent").fill("Lions ✦");
    await page.getByRole("button", { name: "Create match" }).click();
    await expect(page.locator("form").getByRole("alert")).toBeVisible();
    await expect(page.getByLabel("Opponent")).toHaveValue("Lions ✦");
    await expect(verma).not.toBeChecked();
    await page.getByLabel("Opponent").fill("Lions");
    await page.getByRole("button", { name: "Create match" }).click();
    await expect(page).toHaveURL(/\/matches\/[0-9a-f-]+$/);
    const match = new URL(page.url()).pathname.split("/").pop()!;
    expect(sqlValue(`select count(*) from match_participants where match_id = '${match}'`)).toBe("3");

    // Edit Match: the same screen, filled in.
    await page.goto(`/matches/${match}/edit`);
    await expect(page.getByRole("heading", { name: "Edit Match" })).toBeVisible();
    await expect(ticket).toContainText("Sector 9, 3 played");
    // The next one offers Repeat Last Match in the corner.
    await page.goto(`/teams/${team}/matches/new`);
    await page.getByRole("link", { name: "Repeat last match" }).click();
    await expect(page.getByRole("heading", { name: "Repeat Last Match" })).toBeVisible();
    await expect(page.getByLabel("Ground", { exact: true })).toHaveValue("Sector 9");
  });

  test("Add a Cost: what for and how much, then the details; Everyone's shares open when someone is waived", async ({ as }) => {
    const { cap, team, ids } = await squad();
    const m = await rpc<string>(cap, "create_match", { p_team: team, p_match_date: day(-1), p_opponent: "Lions", p_venue: "Test Ground", p_players: Object.values(ids) });
    const page = await as(cap);
    await page.goto(`/matches/${m}/expenses/new`);
    const key = (k: string) => page.getByRole("group", { name: "Number pad" }).getByRole("button", { name: k, exact: true });
    const next = page.getByRole("button", { name: "Next", exact: true });
    await expect(next).toBeDisabled();
    // On one screen: the kinds of cost with none picked, the amount and the pad. Next waits for both.
    const kinds = page.getByRole("group", { name: "What was it for?" });
    await expect(kinds.getByRole("button")).toHaveCount(8);
    await expect(kinds.locator("[aria-pressed=true]")).toHaveCount(0);
    await expect(page.getByText("How much was it?")).toBeVisible();
    for (const k of ["1", "2", "0", "5", "Delete", "0"]) await key(k).click();
    await expect(page.getByText("Now pick what it was for")).toBeVisible();
    await expect(next).toBeDisabled();
    await kinds.getByRole("button", { name: "Ground Fee", exact: true }).click();
    await expect(page.getByText("Ground Fee, ₹300 each if everyone shares")).toBeVisible();
    await expect(page.getByLabel("Amount")).toHaveValue("1,200");
    await next.click();
    await expect(page.getByRole("group", { name: "Number pad" })).toHaveCount(0);
    await expect(page.getByText("₹300 each.")).toBeVisible();

    // Back to the pad and on again: what was chosen stays.
    await page.getByRole("button", { name: "Balls", exact: true }).click();
    await page.getByLabel("Note (optional)").fill("Two new balls");
    await page.getByLabel("Amount").click();
    await expect(page.getByLabel("Note (optional)")).toBeHidden();
    await key("Delete").click();
    await next.click();
    await expect(page.getByLabel("Amount")).toHaveValue("120");
    await expect(page.getByLabel("Note (optional)")).toHaveValue("Two new balls");
    await expect(page.getByRole("button", { name: "Balls", exact: true })).toHaveAttribute("aria-pressed", "true");

    // Everyone: the shares are in one closed section.
    await expect(page.getByLabel("Fee for Neha Kapoor")).toBeHidden();
    await openFold(page, "Each Player's Share");
    await page.getByLabel("Fee for Neha Kapoor").selectOption("waived");
    await page.locator("details.fold summary").click(); // closed again
    await page.getByRole("button", { name: /^Add ₹/ }).click();
    // No reason picked: the section opens to show where.
    await expect(page.getByRole("alert").filter({ hasText: "Neha Kapoor" })).toBeVisible();
    await expect(page.getByLabel("Reason for Neha Kapoor", { exact: true })).toBeVisible();
    await page.getByLabel("Reason for Neha Kapoor", { exact: true }).selectOption({ index: 1 });
    await page.getByRole("button", { name: /^Add ₹/ }).click();
    await expect(page).toHaveURL(new RegExp(`/matches/${m}$`), { timeout: 15_000 });
    const cost = sqlValue(`select id from expenses where match_id = '${m}'`);
    expect(sqlValue(`select amount_paise from expense_shares where expense_id = '${cost}' and player_id = '${ids["Neha Kapoor"]}'`)).toBe("0");

    // Editing it starts on the details, with the section open.
    await page.goto(`/matches/${m}/expenses/${cost}`);
    await expect(page.getByLabel("Fee for Neha Kapoor")).toHaveValue("waived");
    await expect(page.getByLabel("Fee for Neha Kapoor")).toBeVisible();
    await expect(page.getByRole("group", { name: "Number pad" })).toHaveCount(0);
    // Some players: faces, each with his share.
    await page.getByRole("button", { name: "Some players", exact: true }).click();
    const faces = page.getByRole("list", { name: "Who shares it?" });
    await faces.getByLabel("Include Rahul Verma").uncheck();
    await expect(faces.getByRole("listitem").filter({ hasText: "Rahul Sharma" })).toContainText("₹40");
    await expect(faces.getByRole("listitem").filter({ hasText: "Rahul Verma" })).not.toContainText("₹");
  });

  test("Add a Cost with the phone's own keyboard", async ({ as }) => {
    const { cap, team, ids } = await squad();
    const m = await rpc<string>(cap, "create_match", { p_team: team, p_match_date: day(-1), p_opponent: "Lions", p_venue: "Test Ground", p_players: Object.values(ids) });
    const page = await as(cap);
    await page.goto(`/matches/${m}/expenses/new`);
    await page.getByRole("button", { name: "Use phone keyboard" }).click();
    const amount = page.getByLabel("Amount");
    await expect(amount).toBeFocused();
    await expect(amount).toHaveAttribute("inputmode", "decimal");
    await page.keyboard.type("1250.50");
    await expect(amount).toHaveValue("1250.50");
    await page.getByRole("button", { name: "Add ₹1,250.50" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Pick what it was for" })).toBeVisible();
    await page.getByRole("button", { name: "Umpire", exact: true }).click();
    await page.getByRole("button", { name: "Add ₹1,250.50" }).click();
    await expect(page).toHaveURL(new RegExp(`/matches/${m}$`), { timeout: 15_000 });
    expect(sqlValue(`select amount_paise from expenses where match_id = '${m}'`)).toBe("125050");
  });

  test("no sideways scrolling at 360 px, with long names", async ({ as }) => {
    const { cap, team } = await squad();
    sql(`update teams set name = 'The Very Long Named Cricket Club Delhi' where id = '${team}'`);
    const page = await as(cap);
    await page.setViewportSize({ width: 360, height: 740 });
    for (const path of [`/teams/${team}/matches/new`, `/teams/${team}/playing/new`, "/teams/new", "/new?do=ask"]) {
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), path).toBe(false);
    }
  });
});
