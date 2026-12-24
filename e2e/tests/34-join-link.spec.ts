import { confirm, expect, makeTeam, openFold, press, rpc, sql, sqlValue, test, uid, fits } from "./helpers";

/** The address in the "Share join link" WhatsApp message. */
const codeIn = (href: string | null) => decodeURIComponent(href ?? "").match(/\/join\/([A-Za-z0-9_-]{20,40})/)?.[1] ?? "";

test("join link: the captain shares it, a new player asks, the captain approves", async ({ as }) => {
  const name = "Join " + uid();
  const { team } = await makeTeam("amandeep", name);
  const captain = await as("amandeep");
  await captain.goto(`/teams/${team}/players`);
  await openFold(captain, "Team Join Link");
  await press(captain, "Make a join link");
  const share = captain.getByRole("link", { name: "Share join link" });
  await expect(share).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
  await expect(captain.getByTestId("join-link").getByText(/^Works until /)).toBeVisible();
  const code = codeIn(await share.getAttribute("href"));
  expect(code).not.toBe("");

  // Logged out: the team's name, never its players.
  const page = await as(null);
  await page.goto(`/join/${code}`);
  await expect(page.getByTestId("join-team")).toHaveText(name);
  await expect(page.getByText("Amandeep")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scroll").toBe(true);
  await page.getByRole("link", { name: "Log in to join" }).click();
  await expect(page.getByRole("heading", { name: "Log in to join your team" })).toBeVisible();
  const phone = "96" + String(Date.now()).slice(-8);
  await page.getByLabel("Mobile number").fill(phone);
  await press(page, "Send code on WhatsApp");
  await page.getByPlaceholder("••••••").fill("123456");
  await press(page, "Log in");
  // New here: his name and consent first, then straight back to the team.
  await expect(page).toHaveURL(/\/welcome\?next=/);
  await page.getByLabel("Your name").fill("Linked Newcomer");
  await page.getByRole("checkbox").check();
  await press(page, "Continue");
  await expect(page).toHaveURL(new RegExp(`/join/${code}$`));
  expect(sqlValue(`select count(*) from team_join_requests where team_id = '${team}'`), "opening the link asks nothing").toBe("0");
  await press(page, "Ask to join");
  await expect(page.getByText("Request sent.")).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByRole("list", { name: "Waiting to join" })).toContainText(name);

  // The captain's bell leads to the request; the number is masked.
  await captain.goto("/notifications");
  await captain.getByRole("link", { name: new RegExp(`Linked Newcomer wants to join ${name}`) }).click();
  await expect(captain).toHaveURL(new RegExp(`/teams/${team}/players`));
  const box = captain.getByTestId("join-requests");
  await expect(box).toContainText("Linked Newcomer");
  await expect(box).not.toContainText(phone);
  await captain.goto(`/teams/${team}`);
  await expect(captain.locator("main").getByRole("link", { name: /Player wants to join/i })).toContainText("1");
  await captain.goto(`/teams/${team}/players`);
  await press(captain, "Approve Linked Newcomer");
  await expect(box).toHaveCount(0);
  await expect(captain.getByText("2 players")).toBeVisible();

  // He's in: the link now opens the team.
  await page.goto(`/join/${code}`);
  await expect(page).toHaveURL(new RegExp(`/teams/${team}$`));
});

test("join link: declined without a reason; switched off; a wrong link", async ({ as }) => {
  const name = "Decline " + uid();
  const { team } = await makeTeam("amandeep", name);
  sql(`delete from team_join_requests where player_id = (select id from profiles where auth_user_id = 'a0000000-0000-0000-0000-000000000008')`);
  const [{ token }] = await rpc<{ token: string }[]>("amandeep", "share_join_link", { p_team: team });
  const page = await as("olivia");
  await page.goto(`/join/${token}`);
  await press(page, "Ask to join");
  await expect(page.getByText("Request sent.")).toBeVisible();

  const captain = await as("amandeep");
  await captain.goto(`/teams/${team}/players`);
  await confirm(captain, "Decline", "Decline");
  await expect(captain.getByTestId("join-requests")).toHaveCount(0);
  await page.goto("/notifications");
  await expect(page.getByText(`Your request to join ${name} wasn't accepted`)).toBeVisible();
  await page.goto(`/join/${token}`);
  await expect(page.getByText(/You can ask again from/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask to join" })).toHaveCount(0);

  await openFold(captain, "Team Join Link");
  await confirm(captain, "Switch off", "Switch off");
  await expect(captain.getByRole("button", { name: "Make a join link" })).toBeVisible();
  for (const code of [token, "nosuchlinknosuchlink1234", "x"]) {
    await page.goto(`/join/${code}`);
    await expect(page.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();
    await fits(page, "join-dead");
    await expect(page.getByText(name)).toHaveCount(0);
  }
});

test("join link: players and the treasurer don't see it", async ({ as }) => {
  const { team } = await makeTeam("amandeep", "Quiet " + uid(), [{ name: "Olivia Dsouza", phone: "919000000008" }]);
  const page = await as("olivia");
  await page.goto(`/teams/${team}/players`);
  await expect(page.getByRole("heading", { name: "Players" })).toBeVisible();
  await expect(page.getByTestId("join-link")).toHaveCount(0);
});
