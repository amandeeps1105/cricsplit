import { expect, makeTeam, PEOPLE, press, rpc, sql, sqlValue, test, uid } from "./helpers";

const pid = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);
const costs = (match: string) => sql(`select category || ' ' || amount_paise / 100 || ' ' || split_type || ' ' || p.full_name
  from expenses e join profiles p on p.id = e.paid_by where match_id = '${match}' order by amount_paise desc`).split("\n").filter(Boolean);

test("Repeat last match: players, ground and Everyone costs; not food for some, waivers or who paid", async ({ as }) => {
  const { team } = await makeTeam("amandeep", "Repeat " + uid(), [
    { name: "Rahul Sharma", phone: PEOPLE.rahul.phone },
    { name: "Bench Warmer", phone: "98334" + String(Date.now()).slice(-5) },
  ]);
  const captain = pid(PEOPLE.amandeep.auth), rahul = pid(PEOPLE.rahul.auth);
  const page = await as("amandeep");
  // No match yet: nothing to repeat.
  await page.goto(`/teams/${team}/matches/new`);
  await expect(page.getByRole("link", { name: /Repeat last match/ })).toHaveCount(0);

  const m = await rpc<string>("amandeep", "create_match", { p_team: team, p_match_date: "2026-11-01", p_opponent: "Old Rivals", p_venue: "Sector 21 ground", p_players: [captain, rahul] });
  const cost = (category: string, rupees: number, split: string, sharers: object[] = []) => rpc("amandeep", "save_expense", {
    p_expense: null, p_match: m, p_amount_paise: rupees * 100, p_category: category, p_description: null, p_paid_by: rahul, p_split_type: split, p_sharers: sharers });
  await cost("ground", 1200, "all");
  await cost("balls", 400, "all");
  await cost("umpire", 300, "all");
  await cost("food", 250, "selected", [{ player_id: rahul, adjustment: "none" }]);
  await rpc("amandeep", "set_participant_waiver", { p_match: m, p_player: rahul, p_waived: true, p_reason: "Player of the match" });

  await page.goto(`/teams/${team}`);
  // The team page shows no card for it: New match opens a menu with the ways to start one.
  await expect(page.getByRole("link", { name: /Repeat last match/ })).toHaveCount(0);
  const shortcut = page.getByTestId("team-actions").getByRole("button", { name: "New match" });
  await shortcut.click();
  const menu = page.getByRole("dialog", { name: "Start a match" });
  await expect(menu.getByRole("link")).toHaveCount(3);
  // Once it has slid up, it sits at the bottom of the screen.
  await expect.poll(() => menu.evaluate((d) => Math.round(d.getBoundingClientRect().bottom - window.innerHeight))).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scroll").toBe(true);
  // Close, Esc and a tap outside all leave it.
  await menu.getByRole("button", { name: "Close" }).click();
  await expect(menu).toBeHidden();
  await shortcut.click();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await shortcut.click();
  await page.mouse.click(40, 40);
  await expect(menu).toBeHidden();
  // The browser tells the page a moment after the menu is gone.
  await expect.poll(() => page.evaluate(() => document.documentElement.style.overflow), "the page scrolls again").toBe("");
  await shortcut.click();
  await menu.getByRole("link", { name: /Repeat last match/ }).click();
  await expect(page).toHaveURL(/repeat=1/);
  await expect(page.getByLabel("Ground", { exact: true })).toHaveValue("Sector 21 ground");
  await expect(page.getByLabel("Opponent")).toHaveValue("");
  await expect(page.locator('input[name="players"]:checked')).toHaveCount(2);
  await expect(page.locator('input[name="cost"]')).toHaveCount(3); // not the food
  await expect(page.getByTestId("repeat-total")).toHaveText("₹1,900");
  await expect(page.getByLabel("Who paid for these?")).toHaveValue(captain); // not Rahul, who paid last time
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scroll").toBe(true);

  await page.locator("label").filter({ has: page.getByLabel("Include Umpire") }).click();
  await page.getByLabel("Amount for Ground Fee").fill("1500");
  await expect(page.getByTestId("repeat-total")).toHaveText("₹1,900");
  await page.getByLabel("Opponent").fill("New Rivals");
  // Only those ticked as playing can have paid; the list follows the ticks.
  const payer = page.getByLabel("Who paid for these?");
  const row = (name: string) => page.locator("label").filter({ has: page.locator('input[name="players"]') }).filter({ hasText: name });
  await expect(payer.locator("option")).toHaveText(["Amandeep Singh", "Rahul Sharma"]);
  await row("Bench Warmer").click();
  await payer.selectOption({ label: "Bench Warmer" });
  await row("Bench Warmer").click(); // unticked again: ask, don't credit someone else
  await expect(payer).toHaveValue("");
  await press(page, "Create match");
  expect(sqlValue(`select count(*) from matches where team_id = '${team}'`)).toBe("1");
  await row("Bench Warmer").click();
  await payer.selectOption({ label: "Bench Warmer" });

  // A ticked cost with no amount is refused, and nothing typed is lost.
  await page.getByLabel("Amount for Balls").fill("");
  await press(page, "Create match");
  await expect(page.getByText("Enter an amount for each ticked cost, or untick it.")).toBeVisible();
  await expect(page.getByLabel("Amount for Ground Fee")).toHaveValue("1500");
  await expect(page.getByLabel("Opponent")).toHaveValue("New Rivals");
  await expect(page.locator("#paidBy option:checked")).toHaveText("Bench Warmer");
  expect(sqlValue(`select count(*) from matches where team_id = '${team}'`)).toBe("1");
  await page.getByLabel("Amount for Balls").fill("450.50");
  await page.getByRole("button", { name: "Create match" }).dblclick();
  await expect(page).toHaveURL(/\/matches\/[0-9a-f-]+$/);
  await page.waitForLoadState("networkidle");
  expect(sqlValue(`select count(*) from matches where team_id = '${team}'`)).toBe("2");
  const made = page.url().split("/").pop()!;
  expect(sqlValue(`select status || ' ' || opponent || ' ' || venue from matches where id = '${made}'`)).toBe("draft New Rivals Sector 21 ground");
  expect(costs(made)).toEqual(["ground 1500 all Bench Warmer", "balls 450 all Bench Warmer"]);
  expect(sqlValue(`select count(*) from match_participants where match_id = '${made}' and waived`)).toBe("0");
});

test("Repeat last match isn't shown to players", async ({ as }) => {
  const { team } = await makeTeam("amandeep", "Repeat " + uid(), [{ name: "Rahul Sharma", phone: PEOPLE.rahul.phone }]);
  await rpc("amandeep", "create_match", { p_team: team, p_match_date: "2026-11-01", p_opponent: "Old Rivals", p_venue: "Test Ground", p_players: [pid(PEOPLE.rahul.auth)] });
  const page = await as("rahul");
  await page.goto(`/teams/${team}`);
  await expect(page.getByRole("heading", { name: "Matches" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Repeat last match/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New match" })).toHaveCount(0);
});
