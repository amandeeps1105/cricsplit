import { confirm, expect, makeTeam, PEOPLE, press, rpc, sql, sqlValue, test, uid } from "./helpers";

const pid = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);
/** A date some days from now, in India. */
const day = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + n * 86400_000));
const ask = (team: string, opponent: string, n = 5) => rpc<string>("amandeep", "ask_availability", { p_team: team, p_opponent: opponent,
  p_venue: "Sector 21 ground", p_match_date: day(n), p_start_time: "07:30", p_needed: 11, p_reply_by: new Date(Date.now() + 3600_000).toISOString() });
const squad = () => [
  { name: "Rahul Sharma", phone: PEOPLE.rahul.phone }, { name: "Neha Kapoor", phone: PEOPLE.neha.phone },
  { name: "Offline Ollie", phone: "98335" + String(Date.now()).slice(-5) },
];

test("who's playing: asked, answered, and the In players fill in the match", async ({ as }) => {
  const name = "Playing " + uid();
  const { team } = await makeTeam("amandeep", name, squad());
  const captain = await as("amandeep");
  await captain.goto(`/teams/${team}`);
  await captain.locator("[data-tabbar]").getByRole("button", { name: "New match" }).click();
  // No match yet, so nothing to repeat.
  await expect(captain.getByRole("dialog", { name: "Start a match" }).getByRole("link")).toHaveCount(2);
  await captain.getByRole("link", { name: /Ask who's playing/ }).click();
  await captain.getByLabel("Opponent").fill("Royal Rivals");
  await captain.getByLabel("Ground", { exact: true }).fill("Sector 21 ground");
  await captain.getByLabel("Date", { exact: true }).fill(day(5));
  await captain.getByLabel("Start time").fill("07:30");
  await expect(captain.getByLabel("Reply by")).toHaveValue(`${day(4)}T20:00`);
  expect(await captain.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scroll").toBe(true);
  // Refused: the reason shows and nothing typed is lost.
  await captain.getByLabel("Reply by").fill(`${day(6)}T20:00`);
  await press(captain, "Ask the Team");
  await expect(captain.getByText("The reply-by time must be before the match starts.")).toBeVisible();
  await expect(captain.getByLabel("Opponent")).toHaveValue("Royal Rivals");
  await captain.getByLabel("Reply by").fill(`${day(4)}T21:30`);
  await captain.getByRole("button", { name: "Ask the Team" }).click();
  await expect(captain).toHaveURL(/\/playing\/[0-9a-f-]+$/);
  const id = captain.url().split("/").pop()!;
  await expect(captain.getByRole("link", { name: "Share in your group" })).toHaveAttribute("href", new RegExp(`^https://wa\\.me/\\?text=.*${id}`));
  await expect(captain.getByText(/Reply by .*9:30 pm/)).toBeVisible();

  // The player: a bell, the question on Home, one tap to answer.
  const rahul = await as("rahul");
  await rahul.goto("/notifications");
  await rahul.getByRole("link", { name: new RegExp(`Are you playing\\? ${name} vs Royal Rivals`) }).click();
  await expect(rahul).toHaveURL(new RegExp(`/playing/${id}$`));
  await expect(rahul.getByRole("link", { name: "Share in your group" })).toHaveCount(0);
  await expect(rahul.getByRole("button", { name: "Answer for players" })).toHaveCount(0);
  await expect(rahul.getByRole("link", { name: "Create match" })).toHaveCount(0);
  await press(rahul, "Maybe");
  await expect(rahul.getByRole("button", { name: "Maybe", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(rahul.getByTestId("counts")).toHaveText("0 In | 0 Out | 1 Maybe | 3 haven't replied");
  await press(rahul, "In");
  await expect(rahul.getByTestId("counts")).toHaveText("1 In | 0 Out | 3 haven't replied");
  await expect(rahul.getByText("10 more needed for 11")).toBeVisible();
  await rahul.goto("/dashboard");
  await expect(rahul.getByRole("list", { name: "Who's playing" }).getByRole("link", { name: new RegExp(name) })).toContainText("You: In");

  // The captain answers for a player who isn't on CricSplit yet; it says so.
  await captain.reload();
  await press(captain, "Answer for players");
  await press(captain, "In for Offline Ollie");
  await expect(captain.locator("li[data-answer=in]", { hasText: "Offline Ollie" })).toHaveCount(1);
  await press(captain, "Out for Neha Kapoor");
  await expect(captain.getByTestId("counts")).toHaveText("2 In | 1 Out | 1 hasn't replied");
  expect(await captain.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scroll").toBe(true);
  const neha = await as("neha");
  await neha.goto(`/playing/${id}`);
  await expect(neha.getByText("Your captain answered Out for you. Tap to change it.")).toBeVisible();

  // Replies closed: a player can't change it, the captain can. A later time opens them again, other details stay.
  sql(`update availability_questions set reply_by = now() - interval '1 minute' where id = '${id}'`);
  await press(neha, "In"); // the page was open when the time passed
  await expect(neha.getByText(/Replies closed on/).first()).toBeVisible();
  await neha.reload();
  await expect(neha.getByRole("group", { name: "Your answer" })).toHaveCount(0);
  await expect(neha.getByText(/You said Out\. Tell your captain/)).toBeVisible();
  await captain.goto(`/playing/${id}`);
  await captain.getByRole("link", { name: "Change details" }).click();
  await captain.getByLabel("Ground", { exact: true }).fill("Sector 9 ground");
  await captain.getByRole("button", { name: "Save changes" }).click();
  await expect(captain).toHaveURL(new RegExp(`/playing/${id}$`));
  await expect(captain.getByText("Sector 9 ground")).toBeVisible();
  await expect(captain.getByText(/^Replies closed/)).toBeVisible();

  // Nobody owes anything, and no match has a player list, until he makes the match.
  expect(sqlValue(`select count(*) from matches where team_id = '${team}'`)).toBe("0");
  await captain.getByRole("link", { name: "Create match" }).click();
  await expect(captain.getByLabel("Opponent")).toHaveValue("Royal Rivals");
  await expect(captain.getByLabel("Ground", { exact: true })).toHaveValue("Sector 9 ground");
  await expect(captain.getByLabel("Date", { exact: true })).toHaveValue(day(5));
  await expect(captain.locator('input[name="players"]:checked')).toHaveCount(2);
  // Ollie didn't turn up; the captain did.
  const row = (who: string) => captain.locator("label").filter({ has: captain.locator('input[name="players"]') }).filter({ hasText: who });
  await row("Offline Ollie").click();
  await row("Amandeep Singh").click();
  await captain.getByRole("button", { name: "Create match" }).click();
  await expect(captain).toHaveURL(/\/matches\/[0-9a-f-]+$/);
  const match = captain.url().split("/").pop()!;
  expect(sql(`select p.full_name from match_participants m join profiles p on p.id = m.player_id where match_id = '${match}' order by 1`).split("\n"))
    .toEqual(["Amandeep Singh", "Rahul Sharma"]);
  expect(sqlValue(`select status from matches where id = '${match}'`)).toBe("draft");
  await rahul.goto(`/playing/${id}`);
  await expect(rahul.getByText("The match has been added, so answers are closed.")).toBeVisible();
  await rahul.goto(`/teams/${team}`);
  await expect(rahul.getByTestId("whos-playing")).toHaveCount(0);
});

test("who's playing: a tap shows at once, and goes back with the reason if it isn't saved", async ({ as }) => {
  const { team } = await makeTeam("amandeep", "Instant " + uid(), squad());
  const id = await ask(team, "Quick Rivals");
  const saved = () => sqlValue(`select coalesce((select a.answer::text from availability_answers a where a.question_id = '${id}' and a.player_id = '${pid(PEOPLE.rahul.auth)}'), 'none')`);
  const rahul = await as("rahul");
  await rahul.goto(`/playing/${id}`);
  const button = (name: string) => rahul.getByRole("button", { name, exact: true });
  const on = (name: string, yes: boolean) => expect(button(name)).toHaveAttribute("aria-pressed", String(yes));
  await press(rahul, "Maybe");
  await expect(rahul.getByTestId("counts")).toHaveText("0 In | 0 Out | 1 Maybe | 3 haven't replied");

  // The server is held back: the button has already changed. Then a change of mind before the first is saved: the last tap wins.
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  await rahul.route(`**/playing/${id}*`, async (route) => { if (route.request().method() === "POST") await held; await route.continue(); });
  await button("In").click();
  await on("In", true);
  await on("Maybe", false);
  expect(saved()).toBe("maybe");
  await button("Out").click();
  await on("Out", true);
  release();
  await expect(rahul.getByTestId("counts")).toHaveText("0 In | 1 Out | 3 haven't replied");
  await on("Out", true);
  expect(saved()).toBe("out");
  await rahul.unroute(`**/playing/${id}*`);

  // No signal: back to what was saved, and it says so.
  await rahul.context().setOffline(true);
  await button("In").click();
  await expect(rahul.getByText(/No internet|offline|connection|signal/i).first()).toBeVisible();
  await on("Out", true);
  await on("In", false);
  await rahul.context().setOffline(false);

  // Refused by the server (replies closed while the page was open): back again, with the reason.
  sql(`update availability_questions set reply_by = now() - interval '1 minute' where id = '${id}'`);
  await button("In").click();
  await expect(rahul.getByText(/Replies closed on/).first()).toBeVisible();
  await on("Out", true);
  expect(saved()).toBe("out");
});

test("who's playing: nothing for other people; called off", async ({ as }) => {
  const name = "Private " + uid();
  const { team } = await makeTeam("amandeep", name, squad());
  const id = await ask(team, "Secret Rivals");
  const olivia = await as("olivia");
  for (const link of [id, "00000000-0000-0000-0000-000000000000", "x"]) {
    await olivia.goto(`/playing/${link}`);
    await expect(olivia.getByRole("heading", { name: "Nothing to see here" })).toBeVisible();
    await expect(olivia.getByText(/Secret Rivals|Private /)).toHaveCount(0);
  }
  await olivia.goto(`/playing/${id}/edit`);
  await expect(olivia.getByRole("heading", { name: "Nothing to see here" })).toBeVisible();
  const out = await as(null);
  await out.goto(`/playing/${id}`);
  await expect(out.getByRole("heading", { name: "Log in to say if you're playing" })).toBeVisible();
  // A player can't reach the captain's pages.
  const rahul = await as("rahul");
  await rahul.goto(`/teams/${team}/playing/new`);
  await expect(rahul).toHaveURL(new RegExp(`/teams/${team}$`));
  await expect(rahul.getByRole("button", { name: "New match" })).toHaveCount(0);
  await expect(rahul.getByRole("link", { name: /Who's playing/ })).toHaveCount(1); // the open question, not a way to ask

  const captain = await as("amandeep");
  await captain.goto(`/playing/${id}`);
  await confirm(captain, "Call off this match", "Yes, call it off");
  await expect(captain.getByText("The captain called this match off.")).toBeVisible();
  await rahul.goto("/notifications");
  await expect(rahul.getByText(`Called off: ${name} vs Secret Rivals`)).toBeVisible();
  await rahul.goto(`/playing/${id}`);
  await expect(rahul.getByRole("group", { name: "Your answer" })).toHaveCount(0);
});

test("who's playing: the admin's switch hides it and brings it all back", async ({ as }) => {
  const { team } = await makeTeam("amandeep", "Switch " + uid(), squad());
  const id = await ask(team, "Switch Rivals");
  await rpc("rahul", "answer_availability", { p_question: id, p_answer: "in" });
  const admin = await as("admin");
  const captain = await as("amandeep");
  try {
    await admin.goto("/admin/switches");
    const sw = admin.getByRole("switch", { name: "Captains can ask who's playing" });
    await expect(sw).toHaveAttribute("aria-checked", "true"); // the test stack switches everything on
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "false");
    await captain.goto(`/teams/${team}`);
    await expect(captain.getByRole("heading", { name: "Matches" })).toBeVisible();
    await expect(captain.getByTestId("whos-playing")).toHaveCount(0);
    // Nothing to ask and nothing to repeat: New match goes straight there, with no menu.
    await expect(captain.locator("[data-tabbar]").getByRole("link", { name: "New match" })).toBeVisible();
    await captain.goto("/dashboard");
    await expect(captain.getByRole("list", { name: "Who's playing" })).toHaveCount(0);
    await captain.goto(`/playing/${id}`);
    await expect(captain.getByRole("heading", { name: "Nothing to see here" })).toBeVisible();
    await captain.goto(`/teams/${team}/playing/new`);
    await expect(captain).toHaveURL(new RegExp(`/teams/${team}$`));
    await expect(rpc("rahul", "answer_availability", { p_question: id, p_answer: "out" })).rejects.toThrow(/switched off/);
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "true");
    await captain.goto(`/teams/${team}`);
    await expect(captain.getByTestId("whos-playing")).toContainText("1 In");
  } finally {
    sql("update app_settings set on_value = true where key = 'availability_open'");
  }
  expect(sqlValue(`select answer from availability_answers where question_id = '${id}' and player_id = '${pid(PEOPLE.rahul.auth)}'`)).toBe("in");
});

test("who's playing: Help and the Privacy notice explain it", async ({ as }) => {
  const page = await as(null);
  await page.goto("/help#whos-playing");
  await expect(page.getByText(/Saying In doesn't mean you owe anything/)).toBeVisible();
  await page.goto("/privacy");
  await expect(page.getByText("Answers about who's playing: 30 days after the match date, or until you delete your account.")).toBeVisible();
});
