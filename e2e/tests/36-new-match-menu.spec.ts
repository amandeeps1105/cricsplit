import { expect, makeTeam, newPerson, rpc, sql, sqlValue, test, uid } from "./helpers";
import type { Page } from "@playwright/test";

/** A new captain with no other teams: the test people run many. */
function captainOnly(name: string) {
  const who = newPerson(name);
  sql(`update profiles set history_consent_at = now() - interval '30 days' where auth_user_id = '${who.auth}'`);
  return who;
}
const pid = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);
const addMatch = (who: Parameters<typeof rpc>[0], team: string, player: string, opponent: string) => rpc<string>(who, "create_match", {
  p_team: team, p_match_date: "2026-11-01", p_opponent: opponent, p_venue: "Sector 21 ground", p_players: [player] });
const plus = (page: Page) => page.locator("[data-tabbar]").getByRole("button", { name: "New match" });
const menu = (page: Page) => page.getByRole("dialog", { name: "Start a match" });

test("New match on Home and the + : one team goes straight there, and says which team", async ({ as }) => {
  const cap = captainOnly("Solo Cap " + uid());
  const name = "Solo " + uid();
  const { team } = await makeTeam(cap, name, []);
  const page = await as(cap);
  // No match yet: nothing to repeat, but he can ask.
  await page.goto("/dashboard");
  await plus(page).click();
  await expect(menu(page).getByRole("link")).toHaveCount(2);
  await menu(page).getByRole("button", { name: "Close" }).click();

  await addMatch(cap, team, pid(cap.auth), "Old Rivals");
  await page.goto("/dashboard");
  // The + is the only one: no black button on Home or Team (owner, 24 Dec 2026).
  await expect(page.getByRole("button", { name: "New match" })).toHaveCount(1);
  await plus(page).click();
  // Nothing in the menu looks selected before he picks.
  await expect(menu(page)).toBeFocused();
  await expect(menu(page)).toContainText(name);
  await expect(menu(page).getByRole("link")).toHaveCount(3);
  await menu(page).getByRole("link", { name: /Repeat last match/ }).click();
  await expect(page).toHaveURL(new RegExp(`/teams/${team}/matches/new\\?repeat=1$`));
  await expect(page.getByLabel("Ground", { exact: true })).toHaveValue("Sector 21 ground");
  expect(await page.evaluate(() => document.documentElement.style.overflow), "the next page scrolls").toBe("");

  await page.goto("/payments");
  await plus(page).click();
  await menu(page).getByRole("link", { name: /Ask who's playing/ }).click();
  await expect(page).toHaveURL(new RegExp(`/teams/${team}/playing/new$`));
  await page.goto("/dashboard");
  await plus(page).click();
  await menu(page).getByRole("link", { name: /^New match/ }).click();
  await expect(page).toHaveURL(new RegExp(`/teams/${team}/matches/new$`));
});

test("New match with more teams: pick the team after, and only teams where he can do it", async ({ as }) => {
  const cap = captainOnly("Multi Cap " + uid());
  const other = captainOnly("Other Cap " + uid());
  const a = "Alpha " + uid(), b = "Bravo " + uid(), c = "Charlie " + uid();
  const alpha = (await makeTeam(cap, a, [])).team;
  await makeTeam(cap, b, []);
  // Charlie: he's only the treasurer, so he can add matches but not ask.
  const charlie = (await makeTeam(other, c, [{ name: cap.name, phone: cap.phone }])).team;
  sql(`update teams set treasurer_id = '${pid(cap.auth)}' where id = '${charlie}'`);
  await addMatch(cap, alpha, pid(cap.auth), "Old Rivals");
  const page = await as(cap);
  const teams = page.locator("main").getByRole("listitem");

  await page.goto("/dashboard");
  await plus(page).click();
  await expect(menu(page)).toContainText("You'll pick the team next.");
  await menu(page).getByRole("link", { name: /Ask who's playing/ }).click();
  await expect(page.getByRole("heading", { name: "Which team are you asking?" })).toBeVisible();
  await expect(teams).toHaveText([new RegExp(a), new RegExp(b)]);
  await plus(page).click();
  await menu(page).getByRole("link", { name: /Repeat last match/ }).click();
  await expect(page.getByRole("heading", { name: "Repeat which team's last match?" })).toBeVisible();
  await expect(teams).toHaveText([new RegExp(a)]);
  await plus(page).click();
  await menu(page).getByRole("link", { name: /^New match/ }).click();
  await expect(page.getByRole("heading", { name: "Which team played?" })).toBeVisible();
  await expect(teams).toHaveCount(3);

  // On a team's own page the + is for that team: no picking. Only what he can do there is offered.
  await page.goto(`/teams/${charlie}`);
  await expect(page.getByTestId("team-actions")).toHaveCount(0);
  await expect(plus(page).or(page.locator("[data-tabbar]").getByRole("link", { name: "New match" }))).toHaveAttribute("href", `/teams/${charlie}/matches/new`);
  await page.goto(`/teams/${alpha}`);
  await plus(page).click();
  await expect(menu(page)).toContainText(a);
  await menu(page).getByRole("link", { name: /Ask who's playing/ }).click();
  await expect(page).toHaveURL(new RegExp(`/teams/${alpha}/playing/new$`));
  await page.goto(`/teams/${alpha}`);
  await plus(page).click();
  await menu(page).getByRole("link", { name: /Repeat last match/ }).click();
  await expect(page).toHaveURL(new RegExp(`/teams/${alpha}/matches/new\\?repeat=1$`));

  // Already asked about 3 matches in both teams he captains: told so before filling anything in.
  for (const t of [alpha, sqlValue(`select id from teams where name = '${b}'`)]) for (let i = 1; i <= 3; i++) {
    await rpc(cap, "ask_availability", { p_team: t, p_opponent: `Rival ${i}`, p_venue: "Ground", p_start_time: "07:30", p_needed: 11,
      p_match_date: new Date(Date.now() + (3 + i) * 86400_000).toISOString().slice(0, 10), p_reply_by: new Date(Date.now() + 3600_000).toISOString() });
  }
  await page.goto("/new?do=ask");
  await expect(page.getByText("You've asked about 3 matches")).toBeVisible();
});

test("New match: a player who runs no team sees no button and can't ask", async ({ as }) => {
  const who = captainOnly("Just Player " + uid());
  await makeTeam("amandeep", "Plain " + uid(), [{ name: who.name, phone: who.phone }]);
  const page = await as(who);
  await page.goto("/dashboard");
  await expect(page.locator("[data-tabbar]")).toBeVisible();
  await expect(page.getByRole("button", { name: "New match" })).toHaveCount(0);
  await page.goto("/new?do=ask");
  await expect(page.getByText("Only a team's captain can ask who's playing.")).toBeVisible();
});
