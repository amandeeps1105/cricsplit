import type { Page } from "@playwright/test";
import { expect, makeTeam, newPerson, openMore, openTab, rpc, sql, sqlValue, test, uid } from "./helpers";

/** Under Lights, group 3 (owner, 23 Dec 2026): Teams, Team and Match (with every player's split) in the new look. */
const idOf = (who: { auth: string }) => sqlValue(`select id from profiles where auth_user_id = '${who.auth}'`);
const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
function ready(name: string) {
  const who = newPerson(name);
  sql(`update profiles set history_consent_at = now() - interval '30 days' where auth_user_id = '${who.auth}'`);
  return who;
}
type Who = ReturnType<typeof ready>;

/** The captain paid ₹600 ground (₹300 each) and ₹100 of drinks only the player had. */
async function draftMatch(cap: Who, team: string, player: string, opponent = "Lions") {
  const me = idOf(cap);
  const m = await rpc<string>(cap, "create_match", { p_team: team, p_match_date: day(-2), p_opponent: opponent, p_venue: "Test Ground", p_players: [me, player] });
  await rpc(cap, "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
  await rpc(cap, "save_expense", { p_expense: null, p_match: m, p_amount_paise: 10000, p_category: "drinks", p_description: null, p_paid_by: me, p_split_type: "single", p_sharers: [{ player_id: player, adjustment: "none" }] });
  return m;
}
const strip = (page: Page) => page.getByRole("group", { name: "At a glance" });
const setUp = async () => {
  const cap = ready("Look Cap " + uid()), player = ready("Look Player " + uid());
  const name = "Look XI " + uid();
  const { team } = await makeTeam(cap, name, [player]);
  return { cap, player, name, team, match: await draftMatch(cap, team, idOf(player)) };
};

test.describe("Under Lights: Teams, Team, Match", () => {
  test("captain and treasurer by name, one under the other", async ({ as }) => {
    const { cap, player, team } = await setUp();
    const page = await as(player);
    const top = page.getByRole("heading", { level: 1 }).locator("..");
    await page.goto(`/teams/${team}`);
    await expect(top.getByText(`Captain : ${cap.name}`, { exact: true })).toBeVisible();
    await expect(top.getByText(/^Treasurer :/)).toHaveCount(0);
    const other = ready("Vik Treasurer");
    sql(`insert into team_members (team_id, player_id) values ('${team}', '${idOf(other)}')`);
    sql(`update teams set treasurer_id = '${idOf(other)}' where id = '${team}'`);
    await page.reload();
    const [c, t] = [top.getByText(`Captain : ${cap.name}`, { exact: true }), top.getByText(`Treasurer : ${other.name}`, { exact: true })];
    expect((await t.boundingBox())!.y).toBeGreaterThan((await c.boundingBox())!.y + 10);
    // The captain and the treasurer see "You're ..." and the other one's name.
    for (const [who, mine, theirs] of [[cap, "You're Captain", `Treasurer : ${other.name}`], [other, "You're Treasurer", `Captain : ${cap.name}`]] as const) {
      const p = await as(who);
      await p.goto(`/teams/${team}`);
      const head = p.getByRole("heading", { level: 1 }).locator("..");
      await expect(head.getByText(mine, { exact: true })).toBeVisible();
      await expect(head.getByText(theirs, { exact: true })).toBeVisible();
    }
  });

  test("a team with many old matches: the newest come with the page, older ones follow while swiping and in the list", async ({ as }) => {
    const { cap, team } = await setUp();
    sql(`insert into matches (team_id, match_date, opponent, venue, status, finalized_at, first_finalized_at, archived_at)
      select '${team}', current_date - 30 - n, 'Past ' || n, 'Test Ground', 'finalized', now() - interval '30 days', now() - interval '30 days', now() - interval '15 days'
      from generate_series(1, 40) n`);
    // The oldest has a cost: its total must be right when it arrives later.
    const oldest = sqlValue(`select id from matches where team_id = '${team}' and opponent = 'Past 40'`), me = idOf(cap);
    sql(`insert into match_participants (match_id, player_id) values ('${oldest}', '${me}')`);
    sql(`set session_replication_role = replica; with e as (insert into expenses (team_id, match_id, amount_paise, category, paid_by, split_type, created_by)
      values ('${team}', '${oldest}', 45000, 'ground', '${me}', 'all', '${me}') returning id) insert into expense_shares (expense_id, player_id, amount_paise) select id, '${me}', 45000 from e`);

    const page = await as(cap);
    await page.goto(`/teams/${team}`);
    const pile = page.getByRole("list", { name: "Archived matches" }), count = page.getByTestId("stack-count");
    const front = () => pile.locator("li:not([inert])");
    await expect(count).toHaveText("1 of 40");
    await expect(pile.locator("li")).toHaveCount(12);
    await front().getByRole("link").focus();
    for (let i = 2; i <= 14; i++) {
      await expect(front().getByRole("link")).toBeFocused(); // the arrow keys keep working from ticket to ticket
      // A key pressed while a ticket still moves is ignored (a slow test machine): press again once it has settled.
      await expect(async () => {
        if ((await count.textContent()) !== `${i} of 40`) await page.keyboard.press("ArrowRight");
        await expect(count).toHaveText(`${i} of 40`, { timeout: 1500 });
      }).toPass();
      await page.waitForTimeout(700);
      if (i === 9) await expect(pile.locator("li")).toHaveCount(36);
    }
    await expect(front()).toContainText("vs Past 14");
    await page.getByRole("button", { name: "See all 40" }).click();
    await expect(count).toHaveText("36 of 40");
    await page.getByRole("button", { name: "Show Older" }).click();
    await expect(count).toHaveText("40 matches");
    await expect(page.getByRole("button", { name: "Show Older" })).toHaveCount(0);
    await expect(pile.locator("li", { hasText: "vs Past 40" })).toContainText("Total Match Cost : ₹450");
    await expect(pile.locator("li", { hasText: "vs Past 40" })).toBeVisible();
  });

  test("archived matches are a pile of tickets: swipe both ways, the ⓘ, the tick, See All; a long name keeps the logo level", async ({ as }) => {
    const { cap, player, team } = await setUp();
    const [me, pid] = [idOf(cap), idOf(player)];
    sql(`insert into matches (team_id, match_date, opponent, venue, status, finalized_at, first_finalized_at, archived_at)
      select '${team}', current_date - 30 - n, 'Old ' || n, 'Test Ground', 'finalized', now() - interval '30 days', now() - interval '30 days', now() - interval '15 days'
      from generate_series(1, 4) n`);
    sql(`insert into match_participants (match_id, player_id, waived, waive_reason) select id, '${pid}', opponent = 'Old 2', case when opponent = 'Old 2' then 'Scorer' end from matches where team_id = '${team}' and opponent like 'Old %'`);
    // Old 1: a ₹300 ground, all the captain's; he paid it upfront.
    const old1 = sqlValue(`select id from matches where team_id = '${team}' and opponent = 'Old 1'`);
    sql(`insert into match_participants (match_id, player_id) values ('${old1}', '${me}')`);
    sql(`set session_replication_role = replica; with e as (insert into expenses (team_id, match_id, amount_paise, category, paid_by, split_type, created_by)
      values ('${team}', '${old1}', 30000, 'ground', '${me}', 'all', '${me}') returning id) insert into expense_shares (expense_id, player_id, amount_paise) select id, '${me}', 30000 from e`);
    sql(`update teams set name = 'Delhi Dominators Cricket Club' where id = '${team}'`);

    const page = await as(cap);
    await page.goto(`/teams/${team}`);
    const pile = page.getByRole("list", { name: "Archived matches" }), count = page.getByTestId("stack-count");
    const front = () => pile.locator("li:not([inert])");
    await expect(count).toHaveText("1 of 4");
    await expect(front()).toContainText("vs Old 1");
    await expect(front()).toContainText("Total Match Cost : ₹300");
    await expect(front()).toContainText(/Your Share :\s₹300/);
    await pile.scrollIntoViewIfNeeded();
    const swipe = async (dx: number) => {
      const r = (await pile.boundingBox())!, x = r.x + r.width / 2, y = r.y + 30;
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y, { steps: 6 }); await page.mouse.up();
      await page.waitForTimeout(700);
    };
    await swipe(-150);
    await expect(count).toHaveText("2 of 4");
    await expect(front()).toContainText("vs Old 2");
    await expect(front()).toContainText("Didn't play");
    // A small move puts it back; back twice goes round to the oldest. No swipe opens a match.
    await swipe(-20);
    await expect(count).toHaveText("2 of 4");
    await swipe(150); await swipe(150);
    await expect(front()).toContainText("vs Old 4");
    expect(new URL(page.url()).pathname).toBe(`/teams/${team}`);
    await swipe(-150);
    await expect(front()).toContainText("vs Old 1");
    // The ⓘ floats: nothing below moves. The tick says what it means and doesn't open the match.
    const depth = () => page.getByText(/^Team ID/).evaluate((el) => el.getBoundingClientRect().top + scrollY), y = await depth();
    await page.getByRole("button", { name: "What is swiping the tickets?" }).click();
    await expect(page.getByRole("note")).toContainText("Swipe left: the next older match.");
    expect(Math.abs((await depth()) - y)).toBeLessThan(2);
    await page.keyboard.press("Escape");
    await front().getByRole("button", { name: "You collect the money" }).click();
    await expect(page.getByRole("note")).toHaveText("You collect the money");
    // The keyboard, then the list, and a tap that opens the match.
    await front().getByRole("link").focus();
    await page.keyboard.press("ArrowRight");
    await expect(count).toHaveText("2 of 4");
    await page.getByRole("button", { name: "See all 4" }).click();
    await expect(pile.locator("li[inert]")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /vs Old 4/ })).toBeVisible();
    await page.getByRole("button", { name: "Stack them" }).click();
    await expect(pile.locator("li[inert]")).toHaveCount(3);
    const title = (await page.getByRole("heading", { level: 1 }).boundingBox())!, logo = (await page.locator(".ground-top").getByText("DD", { exact: true }).last().boundingBox())!;
    expect(title.height).toBeGreaterThan(80);
    expect(logo.y - title.y).toBeLessThan(30);
    await front().getByRole("link").click();
    await expect(page).toHaveURL(/\/matches\//);

    // The player sees his own part: a waiver says so.
    const his = await as(player);
    await his.goto(`/teams/${team}`);
    await his.getByRole("button", { name: "See all 4" }).click();
    await his.getByRole("listitem").filter({ hasText: "vs Old 2" }).getByRole("button", { name: "Waived" }).click();
    await expect(his.getByRole("note")).toHaveText("Waived");
  });

  test("captain: sliding with a finger shares the dues, with no question after it", async ({ as }) => {
    const { cap, match } = await setUp();
    const page = await as(cap);
    await page.goto(`/matches/${match}`);
    const slide = page.getByRole("button", { name: "Slide to Share Dues" });
    // Halfway and let go: nothing. To the end: shared.
    const drag = (part: number) => slide.evaluate((el, part) => {
      const r = el.getBoundingClientRect(), y = r.top + r.height / 2, to = r.left + 30 + (r.width - 40) * part;
      const fire = (type: string, x: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: "touch", clientX: x, clientY: y }));
      el.setPointerCapture = () => {};
      fire("pointerdown", r.left + 30);
      return new Promise<void>((done) => setTimeout(() => { fire("pointermove", to); setTimeout(() => { fire("pointerup", to); done(); }, 60); }, 60));
    }, part);
    await drag(0.4);
    await expect(slide).toBeEnabled();
    expect(sqlValue(`select status from matches where id = '${match}'`)).toBe("draft");
    // Said at each step (owner, 28 Dec 2026): dark while it saves, green once saved, and it can't be slid again.
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { seen: string[] }).seen = seen;
      new MutationObserver(() => {
        const b = [...document.querySelectorAll<HTMLButtonElement>("button")].find((x) => /Sharing Dues|Dues Shared/.test(x.innerText));
        const now = b && `${b.innerText.trim()} ${b.disabled ? "off" : "ON"}`;
        if (now && seen.at(-1) !== now) seen.push(now);
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    await drag(1);
    await expect(page.getByText("Finalized", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(["Sharing Dues… off", "Dues Shared off"]);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(sqlValue(`select status from matches where id = '${match}'`)).not.toBe("draft");
  });

  test("captain: a click asks first, then he sees who owes; the strips add up", async ({ as }) => {
    const { cap, player, team, match } = await setUp();
    const page = await as(cap);
    await page.goto(`/matches/${match}`);
    await expect(strip(page)).toContainText("Match Cost₹700");
    await expect(strip(page)).toContainText("Played2");
    const slide = page.getByRole("button", { name: "Slide to Share Dues" });
    const ask = page.getByRole("dialog", { name: "Finalize this match?" });
    // A finger tap alone does nothing; a click (a computer's mouse) asks first, and Cancel leaves the match as it was.
    await expect(page.getByTestId("share-note")).toContainText("players get their QR code on WhatsApp");
    await slide.tap();
    await expect(ask).toHaveCount(0);
    await slide.click();
    await expect(ask).toBeVisible();
    await ask.getByRole("button", { name: "Cancel" }).click();
    expect(sqlValue(`select status from matches where id = '${match}'`)).toBe("draft");
    // The Shares tab adds up to the match cost.
    await openTab(page, "Shares");
    await expect(page.getByTestId(`owes-${idOf(player)}`)).toContainText("₹400");
    // On a small phone the reason box is wide enough to read.
    await page.setViewportSize({ width: 360, height: 760 });
    await page.getByTestId(`owes-${idOf(player)}`).getByRole("button", { name: "Waive match fee" }).click();
    expect((await page.getByLabel(`Why waive ${player.name}`, { exact: true }).boundingBox())!.width).toBeGreaterThan(200);
    await page.getByTestId(`owes-${idOf(player)}`).getByRole("button", { name: "Cancel" }).click();
    await slide.click();
    await ask.getByRole("button", { name: "Finalize" }).click();
    await expect(page.getByText("Finalized", { exact: true })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Who Owes" })).toHaveAttribute("aria-selected", "true");
    await expect(strip(page)).toContainText("To Collect₹400");
    await expect(strip(page)).toContainText("Paid0 of 1");
    await expect(page.getByTestId("match-actions").getByRole("link")).toHaveText([/Remind\s*1/, "Share dues"]);

    // Reopened from the Adjust tab: that tab is gone, so the draft opens on Costs, never on an empty page.
    await openTab(page, "Adjust");
    await page.getByRole("button", { name: "Reopen to Make Changes" }).click();
    await page.getByRole("button", { name: "Reopen", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Costs" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("link", { name: "Add cost" })).toBeVisible();
    await rpc(cap, "finalize_match", { p_match: match });

    // Team: the same money, and the squad with each player's Form.
    await page.goto(`/teams/${team}`);
    await expect(strip(page)).toContainText("To Collect₹400");
    // What the stages mean is explained above the first match, once.
    const help = page.getByTestId("stage-help");
    await expect(help).toHaveCount(1);
    expect((await help.boundingBox())!.y).toBeLessThan((await page.locator("[data-stage]").first().boundingBox())!.y);
    await help.getByRole("button").click();
    await expect(page.getByRole("note")).toContainText("Collecting");
    await page.keyboard.press("Escape");
    await page.getByTestId("team-actions").getByRole("link", { name: /Remind\s*1/ }).click();
    await expect(page.getByRole("tab", { name: /Dues/ })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("link", { name: `Remind ${player.name} on WhatsApp` })).toBeVisible();
    await openTab(page, "Squad");
    await expect(page.getByTestId("squad-list").getByRole("listitem")).toHaveCount(2);
    // Verified is a seal beside the name, not a word; the player's card has it too, with his role.
    const mine = page.getByTestId("squad-list").getByRole("listitem").filter({ hasText: "(you)" });
    await expect(mine.getByRole("button", { name: "Verified" })).toBeVisible();
    await expect(mine).toContainText("Captain");
    await mine.locator("[aria-haspopup=dialog]").click();
    const card = page.getByTestId("player-card");
    await expect(card).toContainText(", verified");
    await expect(card).toContainText("Captain");
    await card.getByRole("button", { name: "Close" }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await openMore(page);
    await page.getByRole("dialog").getByRole("link", { name: "Payments", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/teams/${team}/payments$`));
  });

  test("player: Pay on Teams, Team and Match; My Share adds up, also after an extra cost; no captain's controls", async ({ as }) => {
    const { cap, player, name, team, match } = await setUp();
    await rpc(cap, "finalize_match", { p_match: match });
    const page = await as(player);
    await page.goto("/teams");
    await expect(page.getByTestId("team-card")).toContainText("You owe ₹400");
    await expect(page.getByTestId("team-card")).toContainText("2 Players Player");
    await expect(page.getByRole("link", { name: `Pay, ${name}` })).toHaveAttribute("href", `/teams/${team}/pay`);
    await page.goto(`/teams/${team}`);
    await expect(strip(page)).toContainText("You Owe₹400");
    await expect(page.getByTestId("team-pay")).toHaveText("Pay ₹400");
    await expect(page.getByRole("tab")).toHaveText([/^Matches/, /^Squad/]);
    await page.getByRole("link", { name: /vs Lions/ }).click();
    const mine = page.getByTestId("my-share");
    await expect(mine).toContainText("Your share ₹400");
    await expect(mine.getByRole("listitem")).toHaveText([/Ground Fee.*₹300$/, /Drinks.*Just you.*₹100$/]);
    await expect(page.getByTestId("pay-bar")).toContainText("You Owe₹400");
    await expect(page.getByRole("tab", { name: /Adjust|Log|Shares/ })).toHaveCount(0);
    // Tabs stay in reach while reading down, and the last line ends above the Pay bar.
    await openTab(page, "Squad");
    await page.setViewportSize({ width: 360, height: 560 });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.getByRole("tab", { name: "Cost Split" })).toBeInViewport();
    const end = (await page.getByText(/^Match ID/).boundingBox())!, bar = (await page.getByTestId("pay-bar").boundingBox())!;
    expect(end.y + end.height).toBeLessThan(bar.y);

    // ₹200 added after the match was archived: ₹100 more each, shown as its own line, and the total still adds up.
    sql(`update matches set first_finalized_at = now() - interval '20 days', finalized_at = now() - interval '20 days', archived_at = now() where id = '${match}'`);
    await rpc(cap, "add_adjustment", { p_match: match, p_kind: "extra", p_amount_paise: 20000, p_category: "other", p_reason: "Extra balls", p_paid_by: idOf(cap), p_players: null, p_confirm_big: true });
    await page.goto(`/matches/${match}`);
    const lines = await mine.getByRole("listitem").allTextContents();
    const paise = (t: string) => Number(t.match(/₹([\d,.]+)$/)![1].replace(/,/g, ""));
    expect(lines.reduce((t, l) => t + paise(l), 0)).toBe(paise((await mine.locator("p").last().textContent())!));
    await expect(page.getByRole("list", { name: "Adjustments" })).toContainText("Extra balls");
  });

  test("every player's split: names stay put while it's swiped; drafts and other people don't get it", async ({ as }) => {
    const { cap, player, match } = await setUp();
    const page = await as(player);
    await page.goto(`/matches/${match}/split`);
    await expect(page, "a draft has no split yet").toHaveURL(new RegExp(`/matches/${match}$`));
    await rpc(cap, "finalize_match", { p_match: match });
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/matches/${match}/split`);
    const box = page.getByRole("region", { name: /Every player's split/ });
    await box.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
    await expect(box.getByRole("columnheader", { name: "Owes / owed" })).toBeInViewport();
    await expect(box.getByRole("rowheader", { name: new RegExp(player.name) })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const olivia = await as("olivia");
    expect((await olivia.goto(`/matches/${match}/split`))?.status()).toBe(404);
  });

  test("no sideways scrolling and the main button on the first screen: every tab, 320 to 768 px, light and dark, long names, large text", async ({ as }) => {
    test.setTimeout(240_000);
    const cap = ready("Venkatanarasimharajuvaripeta " + uid()), player = ready("Muthuvelayudhapandiyan " + uid());
    const { team } = await makeTeam(cap, "Thiruvananthapuram Gymkhana " + uid(), [player]);
    const draft = await draftMatch(cap, team, idOf(player)), done = await draftMatch(cap, team, idOf(player), "Tigers");
    sql(`update matches set opponent = 'Visakhapatnam Superkings Cricket' where id in ('${draft}', '${done}')`);
    await rpc(cap, "finalize_match", { p_match: done });
    for (const [who, paths] of [
      [cap, ["/teams", `/teams/${team}`, `/teams/${team}#dues`, `/teams/${team}#squad`, `/matches/${draft}`, `/matches/${draft}#shares`, `/matches/${draft}#log`, `/matches/${done}`, `/matches/${done}#scorecard`, `/matches/${done}#adjust`]],
      [player, ["/teams", `/teams/${team}`, `/matches/${done}`, `/matches/${done}#squad`, `/matches/${done}/split`]],
    ] as const) {
      const page = await as(who);
      for (const colorScheme of ["light", "dark"] as const) for (const [width, big] of [[320, false], [360, false], [390, true], [768, false]] as const) {
        await page.emulateMedia({ colorScheme });
        await page.setViewportSize({ width, height: 844 });
        for (const path of paths) {
          await page.goto("about:blank");
          await page.goto(path);
          if (big) await page.addStyleTag({ content: "html{font-size:22px}" });
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${width}${big ? " large text" : ""} (${colorScheme})`).toBeLessThanOrEqual(0);
        }
      }
    }
    // With ordinary names, the button on the photo is on the first screen of a small phone.
    const small = await setUp();
    await rpc(small.cap, "finalize_match", { p_match: small.match });
    const page = await as(small.cap);
    await page.setViewportSize({ width: 360, height: 640 });
    for (const [path, id] of [[`/teams/${small.team}`, "team-actions"], [`/matches/${small.match}`, "match-actions"]]) {
      await page.goto(path);
      const b = (await page.getByTestId(id).boundingBox())!, bar = (await page.locator(".tabbar-body").boundingBox())!;
      expect(b.y + b.height, path).toBeLessThan(bar.y);
    }
  });
});
