import type { Page } from "@playwright/test";
import { expect, makeTeam, newPerson, rpc, sql, sqlValue, test, uid } from "./helpers";

/** Under Lights, group 2 (owner, 23 Dec 2026): the front page, Log in and Home in the new look. */
const idOf = (who: { auth: string }) => sqlValue(`select id from profiles where auth_user_id = '${who.auth}'`);
const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);

function ready(name: string) {
  const who = newPerson(name);
  sql(`update profiles set history_consent_at = now() - interval '30 days' where auth_user_id = '${who.auth}'`);
  return who;
}

/** A finalized match two days ago: the captain paid ₹600, shared with the player (₹300 each). */
async function played(cap: ReturnType<typeof ready>, team: string, player: string, opponent: string) {
  const me = idOf(cap);
  const m = await rpc<string>(cap, "create_match", { p_team: team, p_match_date: day(-2), p_opponent: opponent, p_venue: "Test Ground", p_players: [me, player] });
  await rpc(cap, "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
  await rpc(cap, "finalize_match", { p_match: m });
  return m;
}

const amount = (page: Page) => page.getByTestId("home-amount");
const actions = (page: Page) => page.getByTestId("home-actions");

test.describe("Under Lights: Home", () => {
  test("player: what he owes and for which match, the strip, Pay, See why, both tickets; then In Review", async ({ as }) => {
    const cap = ready("Home Cap " + uid()), player = ready("Home Player " + uid());
    const { team } = await makeTeam(cap, "Home XI " + uid(), [player]);
    const m = await played(cap, team, idOf(player), "Lions");
    const next = await rpc<string>(cap, "create_match", { p_team: team, p_match_date: day(4), p_opponent: "Tigers", p_venue: "Gymkhana", p_players: [idOf(cap), idOf(player)] });

    const page = await as(player);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Good (Morning|Afternoon|Evening), Home$/);
    await expect(page.getByTestId("home-date")).toHaveText(/^[A-Z][a-z]+day, \d{1,2} [A-Z][a-z]+$/);
    await expect(page.getByTestId("home-label")).toHaveText("You owe");
    await expect(amount(page)).toHaveText("₹300");
    await expect(page.getByText(/^Home XI .*, for the Lions match$/)).toBeVisible();
    const strip = page.getByRole("navigation", { name: "At a glance" });
    await expect(strip.getByRole("link")).toHaveCount(3);
    await expect(strip).toContainText("vs Lions1 of 2 paid");
    await expect(page.getByTestId("home-pay")).toHaveText("Pay ₹300");
    await expect(page.getByTestId("home-pay")).toHaveAttribute("href", `/teams/${team}/pay`);
    await expect(actions(page).getByRole("link", { name: "See why" })).toHaveAttribute("href", `/matches/${m}`);
    await expect(page.getByTestId("next-match")).toHaveAttribute("href", `/matches/${next}`);
    await expect(page.getByTestId("next-match")).toContainText("Costs come later.");
    await expect(page.getByTestId("last-match")).toContainText("Your share₹300Not paid");
    await expect(page.getByTestId("last-match").locator(".ticket-stub svg")).toHaveCount(0);
    // The strip and the main button are on the first screen, above the bottom bar, even on a small phone.
    await page.setViewportSize({ width: 360, height: 640 });
    const pay = (await page.getByTestId("home-pay").boundingBox())!, bar = (await page.locator(".tabbar-body").boundingBox())!;
    expect(pay.y + pay.height).toBeLessThan(bar.y);

    await rpc(player, "claim_payment", { p_team: team, p_amount_paise: 30000, p_method: "cash", p_app: null, p_utr: null });
    await page.goto("/dashboard");
    await expect(page.getByTestId("home-label")).toHaveText("Your payment is In Review");
    await expect(page.getByTestId("home-in-review")).toBeVisible();
    await expect(page.getByTestId("home-pay")).toHaveCount(0);
    await expect(page.getByTestId("last-match")).toContainText("In Review");

    // His captain: Approve first, Remind beside it; once approved, everyone is square.
    const boss = await as(cap);
    await boss.goto("/dashboard");
    await expect(boss.getByTestId("home-label")).toHaveText("Your players owe");
    await expect(amount(boss)).toHaveText("₹300");
    await expect(actions(boss).getByRole("link", { name: "Approve 1 payment" })).toHaveAttribute("href", `/teams/${team}/payments`);
    await actions(boss).getByRole("link", { name: "Remind" }).click();
    await expect(boss).toHaveURL(new RegExp(`/teams/${team}#dues$`));
    await expect(boss.getByRole("tab", { name: /Dues/ })).toHaveAttribute("aria-selected", "true");
    const pays = sqlValue(`select id from payments where team_id = '${team}'`);
    await rpc(cap, "confirm_payment", { p_payment: pays });
    // The captain has a share too, so he counts: 2 played, both have paid (owner, 29 Dec 2026).
    await boss.goto("/dashboard");
    await expect(boss.getByTestId("last-match")).toContainText("Your share₹300Everyone paid");
    await expect(boss.getByRole("navigation", { name: "At a glance" })).toContainText("vs LionsEveryone paid");
    await boss.goto(`/matches/${m}`);
    await expect(boss.locator(".board")).toContainText("Paid2 of 2");
    await page.goto("/dashboard");
    await expect(page.getByTestId("home-label")).toHaveText("You owe nothing");
    await expect(amount(page)).toHaveText("₹0");
    await expect(page.getByTestId("last-match")).toContainText("Your share₹300Paid");
    await expect(page.getByTestId("last-match").locator(".ticket-stub svg")).toHaveCount(1); // the tick: only when paid
    await expect(page.getByTestId("last-match")).toContainText(/\d+ [A-Z][a-z]+, [A-Z][a-z]+dayPlayers : 2/);
    await expect(page.getByTestId("settled")).toContainText("₹300 of ₹300 settled100%");
  });

  test("nothing yet: one button to start a team, a dash for Collected, and a word on History", async ({ as }) => {
    const cap = ready("Empty Cap " + uid());
    const page = await as(cap);
    for (const path of ["/dashboard", "/teams"]) {
      await page.goto(path);
      await expect(page.getByText("No teams yet")).toBeVisible();
      await expect(page.locator('a[href="/teams/new"]')).toHaveCount(1);
      await expect(page.getByRole("link", { name: "Start a New Team" })).toBeVisible();
    }
    const { team } = await makeTeam(cap, "Empty XI " + uid(), []);
    await page.goto(`/teams/${team}`);
    await expect(page.locator(".board")).toContainText("Collected–");
    await page.goto(`/teams/${team}/payments`);
    await expect(page.getByText("Every payment you approve, record or turn down is kept here.")).toBeVisible();
    await page.goto("/teams");
    await expect(page.getByRole("link", { name: "Start a New Team" })).toBeVisible();
    await page.goto("/dashboard");
    await expect(page.getByRole("link", { name: "New team" })).toBeVisible();
  });

  test("captain of two teams: the amounts add up, and Remind asks which team", async ({ as }) => {
    const cap = ready("Two Cap " + uid()), player = ready("Two Player " + uid());
    const a = "First " + uid(), b = "Second " + uid();
    const one = (await makeTeam(cap, a, [player])).team, two = (await makeTeam(cap, b, [player])).team;
    await played(cap, one, idOf(player), "Lions");
    await played(cap, two, idOf(player), "Tigers");
    const page = await as(cap);
    await page.goto("/dashboard");
    await expect(amount(page)).toHaveText("₹600");
    await expect(page.getByText("2 teams, 2 players yet to pay")).toBeVisible();
    await actions(page).getByRole("button", { name: "Remind" }).click();
    const pick = page.getByRole("dialog", { name: "Remind which team?" });
    await expect(pick.getByRole("listitem")).toHaveCount(2);
    await pick.getByRole("link", { name: new RegExp(b) }).click();
    await expect(page).toHaveURL(new RegExp(`/teams/${two}#dues$`));

    // The player owes both: Pay goes to Payments, and each team is listed with its match.
    const p = await as(player);
    await p.goto("/dashboard");
    await expect(p.getByTestId("home-pay")).toHaveAttribute("href", "/payments");
    await expect(p.getByTestId("home-money").getByRole("listitem")).toHaveCount(2);
    await expect(p.getByTestId("home-money")).toContainText(`You owe ${a}vs Lions, `);
  });

  test("Next Match: only what's still to be played; a match shared today is the Last Match", async ({ as }) => {
    const cap = ready("Next Cap " + uid()), player = ready("Next Player " + uid());
    const { team } = await makeTeam(cap, "Next XI " + uid(), [player]);
    const todayIST = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
    const today = await rpc<string>(cap, "create_match", { p_team: team, p_match_date: todayIST, p_opponent: "Hawks", p_venue: "Test Ground", p_players: [idOf(cap), idOf(player)] });
    const page = await as(player);
    const strip = page.getByRole("navigation", { name: "At a glance" });

    // Today, costs not shared yet: still to be played.
    await page.goto("/dashboard");
    await expect(strip).toContainText("Next MatchToday");
    await expect(page.getByTestId("next-match")).toHaveAttribute("href", `/matches/${today}`);
    await expect(page.getByTestId("last-match")).toHaveCount(0);

    // Shared the same day: played. "Next Match" goes from the strip and from below.
    await rpc(cap, "save_expense", { p_expense: null, p_match: today, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: idOf(cap), p_split_type: "all", p_sharers: [] });
    await rpc(cap, "finalize_match", { p_match: today });
    await page.goto("/dashboard");
    await expect(page.getByTestId("last-match")).toHaveAttribute("href", `/matches/${today}`);
    await expect(page.getByTestId("last-match")).toContainText("Your share₹300Not paid");
    await expect(page.getByText("Next Match")).toHaveCount(0);
    await expect(page.getByTestId("next-match")).toHaveCount(0);
    await expect(strip.getByRole("link")).toHaveCount(2);
    await expect(strip).toContainText("vs Hawks1 of 2 paid");
    await expect(page.getByText(/, for the Hawks match$/)).toBeVisible();
  });

  test("the photo and sky follow light and dark; Reduce motion stops the sky; the grass waits for a scroll", async ({ as }) => {
    const page = await as("rahul");
    const asked: string[] = [];
    page.on("request", (r) => { const m = r.url().match(/(stadium|edge|clouds)-(day|night)/); if (m) asked.push(`${m[1]}-${m[2]}`); });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto("/dashboard");
    await page.waitForTimeout(1200);
    expect(asked).toContain("stadium-night");
    expect(asked.some((x) => x.endsWith("-day")), "only this mode's pictures").toBe(false);
    await expect(page.getByTestId("live-sky")).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.locator(".grass")).toHaveAttribute("data-near", "");
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.goto("/dashboard");
    await expect(page.getByTestId("live-sky")).toBeAttached();
  });

  test("Hide amounts blurs every amount on the first screen", async ({ as }) => {
    const page = await as("rahul");
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Hide amounts" }).click();
    await expect(amount(page)).toHaveCSS("filter", /blur/);
    await expect(page.getByTestId("home-pay").locator(".private")).toHaveCSS("filter", /blur/);
    await page.getByRole("button", { name: "Show amounts" }).click();
    await expect(amount(page)).toHaveCSS("filter", "none");
  });
});

test.describe("Under Lights: front page and Log in", () => {
  test("the form, the sample ticket, the four points and the links; no sideways scrolling; words stay off the grass", async ({ as }) => {
    const page = await as(null);
    for (const colorScheme of ["light", "dark"] as const) for (const width of [320, 360, 390, 768]) {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 844 });
      for (const path of ["/", "/login", `/login?next=${encodeURIComponent("/playing/x")}`]) {
        await page.goto(path);
        await expect(page.getByLabel("Mobile number")).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
        const gap = await page.evaluate(() => {
          const last = [...document.querySelectorAll("main a")].pop()!.getBoundingClientRect(), g = document.querySelector(".grass")!.getBoundingClientRect();
          return g.top + g.height * 0.3 - last.bottom;   // the grass fades in over its first third
        });
        expect(gap, `${path} at ${width}: text above the grass`).toBeGreaterThan(0);
      }
    }
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "How a Match Looks" })).toBeVisible();
    for (const t of ["Split in seconds", "Collect on UPI", "See who pays on time", "Want it for your team?"]) await expect(page.getByText(t)).toBeVisible();
    await expect(page.getByText(/UPI link/)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Contact" })).toHaveAttribute("href", /^mailto:/);
    await expect(page.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms");
    await page.goto("/login?ended=1");
    await expect(page.getByText(/You were logged out here/)).toBeInViewport();
  });
});

test("tablets and computers: the phone's layout in the middle, plain space on both sides", async ({ as }) => {
  for (const [who, paths] of [[null, ["/", "/login"]], ["amandeep", ["/dashboard", "/teams", "/payments", "/profile"]]] as const) {
    const page = await as(who);
    for (const width of [768, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of paths) {
        await page.goto(path);
        const box = (await page.locator(".ground").first().boundingBox())!;
        expect(box.width, `${path} at ${width}`).toBe(512);
        expect(box.x, `${path} at ${width}`).toBe((width - 512) / 2);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
      }
    }
  }
});
