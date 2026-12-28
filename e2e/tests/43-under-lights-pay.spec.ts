import path from "node:path";
import { expect, fits, makeTeam, newPerson, rpc, sql, sqlValue, submitButton, test, toStep2, uid } from "./helpers";

/** Under Lights, group 4 (owner, 23 Dec 2026): Pay in two steps, and Payments. How paying works is tested in 04, 16 and 26. */
const idOf = (who: { auth: string }) => sqlValue(`select id from profiles where auth_user_id = '${who.auth}'`);
const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);

/** A player who owes ₹300 a match; the captain collects and has a UPI ID. */
async function owes(opponents: string[]) {
  const cap = newPerson("Pay Cap " + uid()), player = newPerson("Pay Player " + uid());
  for (const p of [cap, player]) sql(`update profiles set history_consent_at = now() - interval '30 days' where auth_user_id = '${p.auth}'`);
  await rpc(cap, "update_my_profile", { p_full_name: cap.name, p_upi_id: "looks.cap@okaxis" });
  const name = "Pay XI " + uid();
  const { team } = await makeTeam(cap, name, [player]);
  for (const [i, opponent] of opponents.entries()) {
    const m = await rpc<string>(cap, "create_match", { p_team: team, p_match_date: day(-1 - i), p_opponent: opponent, p_venue: "Test Ground", p_players: [idOf(cap), idOf(player)] });
    await rpc(cap, "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: idOf(cap), p_split_type: "all", p_sharers: [] });
    await rpc(cap, "finalize_match", { p_match: m });
  }
  return { cap, player, team, name };
}

test.describe("Under Lights: Pay and Payments", () => {
  test("two steps: what was typed stays when going back, and nothing is sent until the slide", async ({ as }) => {
    const { cap, player, team } = await owes(["Lions"]);
    const page = await as(player);
    await page.goto(`/teams/${team}/pay`);
    await expect(page.getByTestId("pay-step")).toHaveText("Step 1 of 2");
    await expect(page.getByTestId("pay-amount")).toHaveText("₹300");
    await expect(page.getByText(`To ${cap.name}, captain`)).toBeVisible();
    await expect(page.getByLabel("Amount to pay")).toBeHidden();

    // Part of it: the box opens empty with the cursor in it; the QR code, the ticket and the heading follow what is typed.
    await page.getByRole("button", { name: "Part of It" }).click();
    await expect(page.getByLabel("Amount to pay")).toBeFocused();
    await expect(page.getByRole("button", { name: "I've Paid" })).toBeDisabled();
    await expect(page.getByText("Enter the amount first.")).toBeVisible();
    await page.keyboard.type("120");
    await expect(page.getByText("You'll still owe ₹180 after this.")).toBeVisible();
    await expect(page.getByTestId("pay-amount")).toHaveText("₹120");
    await expect(page.getByTestId("pay-qr")).toHaveAttribute("data-upi-link", /&am=120\.00&/);

    await toStep2(page);
    await expect(page.getByTestId("pay-qr")).toBeHidden();
    await expect(submitButton(page)).toHaveText("Choose How You Paid");
    await page.getByRole("radio", { name: "Google Pay" }).click();
    await expect(submitButton(page)).toHaveText("Add Your Proof First");
    // The arrow, and the phone's own Back, go to step 1; the amount and the choice stay.
    await page.getByRole("button", { name: "Back to step 1" }).click();
    await expect(page.getByTestId("pay-step")).toHaveText("Step 1 of 2");
    await expect(page.getByLabel("Amount to pay")).toHaveValue("120");
    await toStep2(page);
    await expect(page.getByRole("radio", { name: "Google Pay" })).toHaveAttribute("aria-checked", "true");
    await page.goBack();
    await expect(page.getByTestId("pay-step")).toHaveText("Step 1 of 2");
    expect(sqlValue(`select count(*) from payments where team_id = '${team}'`)).toBe("0");

    // A reload forgets what was typed, so it starts at the QR code again.
    await toStep2(page);
    await page.reload();
    await expect(page.getByTestId("pay-step")).toHaveText("Step 1 of 2");
    await expect(page.getByLabel("Amount to pay")).toHaveValue("300");
  });

  test("sent: the receipt, what is still owed, and Done", async ({ as }) => {
    const { player, cap, team, name } = await owes(["Lions"]);
    const page = await as(player);
    await page.goto(`/teams/${team}/pay`);
    await page.getByRole("button", { name: "Part of It" }).click();
    await page.getByLabel("Amount to pay").fill("100");
    await toStep2(page);
    await page.getByRole("radio", { name: "Cash" }).click();
    await submitButton(page).click();
    await expect(page.getByText("Your payment time is locked.")).toBeVisible();
    // The ball is beside the amount, and where the payment stands comes next, all on the first screen.
    await expect(page.locator(".ball-photo > img")).toBeInViewport();
    // Its shadow is no drop-shadow effect: iPhones showed that as a square for a moment (owner, 28 Dec 2026).
    for (const part of [".ball-photo", ".ball-photo > img"]) await expect(page.locator(part)).toHaveCSS("filter", "none");
    // Nothing is wider than the screen, so the page can't be pushed sideways (owner, 29 Dec 2026).
    await fits(page, "pay-sent");
    await expect(page.getByTestId("payment-steps").getByRole("listitem")).toHaveText([/^Sent\d{1,2}:\d{2} [ap]m$/, /^In Review\S+ checks it$/, "PaidOnce approved"]);
    await expect(page.getByRole("link", { name: "Let Them Know" })).toBeInViewport();
    const receipt = page.locator("dl").first();
    for (const line of [cap.name, name, "₹100", "Cash"]) await expect(receipt).toContainText(line);
    await expect(page.getByRole("link", { name: "Let Them Know" })).toHaveAttribute("href", /wa\.me|whatsapp/);
    await expect(page.getByTestId("still-owe")).toContainText("₹200");
    await page.getByTestId("still-owe").getByRole("link", { name: "Pay" }).click();
    await expect(page.getByTestId("pay-amount")).toHaveText("₹200");
    await expect(page.getByText("₹100 you've paid is In Review.")).toBeVisible();
  });

  test("a finger's slide after a screenshot: dark while it's sent, then a green tick for a good second", async ({ as }) => {
    const { player, team } = await owes(["Lions"]);
    const page = await as(player);
    await page.goto(`/teams/${team}/pay`);
    await toStep2(page);
    await page.getByRole("radio", { name: "Google Pay" }).click();
    await page.getByTestId("proof-input").first().setInputFiles(path.join(__dirname, "..", "fixtures", "photo.jpg"));
    await expect(page.getByTestId("proof-done")).toBeVisible();
    await expect(submitButton(page)).toHaveText(/for review$/);
    // As long as on a phone: the save takes a second.
    await page.route(`**/teams/${team}/pay*`, async (route) => {
      if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, 1000));
      await route.continue();
    });
    await submitButton(page).evaluate((el) => {
      const seen: [string, number][] = [];
      (window as unknown as { seen: typeof seen }).seen = seen;
      const look = () => {
        const now = el.isConnected ? (el as HTMLElement).innerText.trim() : "gone";
        if (seen.at(-1)?.[0] !== now) seen.push([now, performance.now()]);
        requestAnimationFrame(look);
      };
      const r = el.getBoundingClientRect(), to = r.right - 10;
      const fire = (type: string, x: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: "touch", clientX: x, clientY: r.top + 20 }));
      el.setPointerCapture = () => {};
      fire("pointerdown", r.left + 30);
      setTimeout(() => { fire("pointermove", to); setTimeout(() => { look(); fire("pointerup", to); }, 60); }, 60);
    });
    await expect(page.getByText("Your payment time is locked.")).toBeVisible();
    await page.waitForTimeout(200);
    const seen = await page.evaluate(() => (window as unknown as { seen: [string, number][] }).seen);
    expect(seen.map((s) => s[0]).slice(1)).toEqual(["Sending…", "Payment Sent", "gone"]);
    expect(seen[2][1] - seen[1][1]).toBeGreaterThan(700);
    expect(seen[3][1] - seen[2][1]).toBeGreaterThan(900);
    expect(sqlValue(`select count(*) from payments where team_id = '${team}'`)).toBe("1");
  });

  test("a slide that is refused (no signal) says so, and the button can be slid again", async ({ as }) => {
    const { player, team } = await owes(["Lions"]);
    const page = await as(player);
    await page.goto(`/teams/${team}/pay`);
    await toStep2(page);
    await page.getByRole("radio", { name: "Cash" }).click();
    const slide = () => submitButton(page).evaluate((el) => {
      const r = el.getBoundingClientRect(), to = r.right - 10;
      const fire = (type: string, x: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: "touch", clientX: x, clientY: r.top + 20 }));
      el.setPointerCapture = () => {};
      fire("pointerdown", r.left + 30);
      return new Promise<void>((done) => setTimeout(() => { fire("pointermove", to); setTimeout(() => { fire("pointerup", to); done(); }, 60); }, 60));
    });
    await page.context().setOffline(true);
    await slide();
    await expect(page.getByRole("alert").filter({ hasText: "offline" })).toBeVisible();
    await expect(submitButton(page)).toBeEnabled();
    await page.context().setOffline(false);
    await slide();
    await expect(page.getByText("Your payment time is locked.")).toBeVisible();
    expect(sqlValue(`select count(*) from payments where team_id = '${team}'`)).toBe("1");
  });

  test("Payments: each team to pay names its match, or how many; nothing scrolls sideways", async ({ as }) => {
    const { player, team, name } = await owes(["Lions", "Tigers"]);
    const page = await as(player);
    await page.goto("/payments");
    const row = page.locator(`main a[href="/teams/${team}/pay"]`);
    await expect(row).toContainText(name);
    await expect(row).toContainText("₹600");
    await expect(row.getByTestId("to-pay-for")).toHaveText("2 matches");
    await rpc(player, "claim_payment", { p_team: team, p_amount_paise: 30000, p_method: "cash", p_app: null, p_utr: null });
    await page.reload();
    await expect(row).toContainText("₹300");
    for (const width of [360, 390, 768]) for (const path of ["/payments", `/teams/${team}/pay`]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  });
});
