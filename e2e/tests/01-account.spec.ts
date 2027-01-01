import path from "node:path";
import { confirm, expect, newPerson, PEOPLE, press, rpc, sql, sqlValue, test, uid, openFold, openTab } from "./helpers";

test.describe("Signing in and the first visit", () => {
  test("visitors see the landing page; private pages send them to log in", async ({ as }) => {
    const page = await as(null);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Won by 4 runs. Now collect ₹4,400 from 11 players." })).toBeVisible();
    for (const path of ["/dashboard", "/teams", "/profile", "/admin"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("the app's bot-check page opens without logging in and says it's off until set up", async ({ as }) => {
    const page = await as(null);
    await page.addInitScript(() => {
      (window as unknown as { botCheckReplies: string[] }).botCheckReplies = [];
      (window as unknown as { ReactNativeWebView: { postMessage(m: string): void } }).ReactNativeWebView = {
        postMessage: (m) => (window as unknown as { botCheckReplies: string[] }).botCheckReplies.push(m),
      };
    });
    await page.goto("/bot-check");
    await expect(page).toHaveURL(/\/bot-check$/);
    await expect.poll(() => page.evaluate(() => (window as unknown as { botCheckReplies: string[] }).botCheckReplies)).toEqual(['{"off":true}']);
    // Inside the app it's a short, wide strip: none of the website's extras show in it.
    await page.setViewportSize({ width: 360, height: 70 });
    const shown = await page.evaluate(() => ({
      rotate: getComputedStyle(document.querySelector(".rotate-notice")!).display,
      app: getComputedStyle(document.querySelector(".app-root")!).display,
    }));
    expect(shown).toEqual({ rotate: "none", app: "block" });
    await expect(page.locator("[data-tabbar]")).toHaveCount(0);
    // No bot check on the login screen either while it's off.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login");
    await expect(page.getByTestId("bot-check")).toHaveCount(0);
  });

  test("the tabs show only when logged in, on every page", async ({ as }) => {
    const visitor = await as(null);
    for (const path of ["/", "/login", "/help", "/privacy"]) {
      await visitor.goto(path);
      await expect(visitor.getByRole("main").or(visitor.locator("body")).first()).toBeVisible();
      await expect(visitor.locator("[data-tabbar]")).toHaveCount(0);
    }
    const player = await as("rahul");
    await player.goto("/help");
    await expect(player.locator("[data-tabbar]")).toBeVisible();
  });

  test("the Terms of Service open without logging in and are linked from the login screen", async ({ as }) => {
    const page = await as(null);
    await page.goto("/login");
    await page.getByRole("link", { name: "Terms of Service" }).click();
    await expect(page).toHaveURL(/\/terms$/);
    await expect(page.getByRole("heading", { name: "Terms of Service" })).toBeVisible();
    await expect(page.getByText("You must be at least 18 years old.")).toBeVisible();
    await expect(page.getByText(/courts in New\s+Delhi/)).toBeVisible();
    await expect(page.getByRole("link", { name: "privacy notice" })).toHaveAttribute("href", "/privacy");
    // Back returns to the login screen; opened directly, Back goes to the start page.
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/privacy");
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Won by 4 runs. Now collect ₹4,400 from 11 players." })).toBeVisible();
  });

  test("the privacy notice covers messages, helpers, retention and rights; licences are public", async ({ as }) => {
    const page = await as(null);
    await page.goto("/privacy");
    for (const h of ["Who we are", "Why we're allowed to use it", "WhatsApp messages", "Companies that help run CricSplit",
      "Cookies and your phone", "How long we keep it", "Your rights"]) {
      await expect(page.getByRole("heading", { name: h })).toBeVisible();
    }
    await expect(page.getByText(/only to send your login/)).toHaveCount(0);
    await expect(page.getByText(/Data Protection Board of India/).first()).toBeVisible();
    await page.goto("/terms");
    await page.getByRole("link", { name: "Open-source licences" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Open-source licences" })).toBeVisible();
    await expect(page.getByText("react-easy-crop")).toBeVisible();
  });

  test("Back on the privacy notice and terms returns to Profile", async ({ as }) => {
    const page = await as("olivia");
    await page.goto("/profile");
    for (const name of ["Privacy notice", "Terms of Service"]) {
      await page.getByRole("link", { name }).click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      await page.getByRole("button", { name: "Back" }).click();
      await expect(page).toHaveURL(/\/profile$/);
    }
  });

  test("a new player logs in with a WhatsApp code and finishes the welcome step", async ({ as }) => {
    const page = await as(null);
    const phone = "98" + String(Date.now()).slice(-8);
    await page.goto("/login");
    await page.getByLabel("Mobile number").fill(phone);
    await press(page, "Send code on WhatsApp");
    await page.getByPlaceholder("••••••").fill("111111");
    await press(page, "Log in");
    await expect(page.locator("[role=alert]:not(#__next-route-announcer__)")).toContainText("didn't work");
    await page.getByPlaceholder("••••••").fill("123456");
    await press(page, "Log in");
    await expect(page).toHaveURL(/\/welcome/);

    await page.getByLabel("Your name").fill("Test Newcomer");
    await page.getByRole("textbox", { name: /UPI ID/ }).fill("newcomer@okaxis");
    await page.getByRole("checkbox").check();
    await press(page, "Continue");
    await expect(page).toHaveURL(/\/dashboard/);
    expect(sqlValue(`select full_name from profiles where phone = '91${phone}'`)).toBe("Test Newcomer");
    // Stored masked; the real ID only encrypted.
    expect(sqlValue(`select upi_id <> 'newcomer@okaxis' and upi_enc is not null from profiles where phone = '91${phone}'`)).toBe("t");
  });

  test("a player the captain already added picks up their matches on first login", async ({ as }) => {
    const phone = "97" + String(Date.now()).slice(-8);
    const team = sqlValue("select id from teams where name = 'Office XI'");
    sql(`set request.jwt.claim.sub = '${PEOPLE.amandeep.auth}'; set role authenticated; select add_player('${team}', 'Late Joiner', '${phone}')`);
    const page = await as(null);
    await page.goto("/login");
    await page.getByLabel("Mobile number").fill(phone);
    await press(page, "Send code on WhatsApp");
    await page.getByPlaceholder("••••••").fill("123456");
    await press(page, "Log in");
    await expect(page).toHaveURL(/\/welcome/);
    await expect(page.getByLabel("Your name")).toHaveValue("Late Joiner");
    await page.getByRole("checkbox").check();
    await press(page, "Continue");
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText("Office XI").first()).toBeVisible();
    // Logging in again doesn't make a second account.
    expect(sqlValue(`select count(*) from profiles where phone = '91${phone}'`)).toBe("1");
  });

  test("a shared Pay link: log in, then land straight on the Pay screen", async ({ as }) => {
    const team = sqlValue("select id from teams where name = 'Office XI'");
    const page = await as(null);
    await page.goto(`/teams/${team}/pay`);
    await expect(page).toHaveURL(/\/login\?next=/);
    await expect(page.getByRole("heading", { name: "Log in to pay your dues" })).toBeVisible();
    await page.getByLabel("Mobile number").fill(PEOPLE.rahul.phone.slice(2));
    await press(page, "Send code on WhatsApp");
    await expect(page.getByText(/on WhatsApp from CricSplit \(\+91 92057 01105\)/)).toBeVisible();
    await page.getByPlaceholder("••••••").fill("123456");
    await press(page, "Log in");
    await expect(page).toHaveURL(new RegExp(`/teams/${team}/pay$`));
    await expect(page.getByRole("heading", { name: "Pay your dues" })).toBeVisible();
  });

  test("logged-in people skip the landing and login pages; log out works", async ({ as }) => {
    const page = await as("olivia");
    await page.goto("/login");
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto("/profile");
    // Help & account card: FAQs, support email, privacy notice. Log out and delete account: the three dots.
    await expect(page.getByRole("link", { name: /Support/ })).toHaveAttribute("href", /^mailto:hello@cricsplit\.com/);
    await expect(page.getByRole("link", { name: "Privacy notice" })).toHaveAttribute("href", "/privacy");
    await expect(page.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms");
    await page.getByRole("button", { name: "More", exact: true }).click();
    await expect(page.getByRole("link", { name: "Delete account" })).toHaveAttribute("href", "/profile/delete");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("link", { name: "Help & FAQs" }).click();
    await openTab(page, "FAQs");
    await page.getByText("Where do I find the UTR?").click();
    await expect(page.getByText(/12-digit number called UPI reference/)).toBeVisible();
    await page.goto("/profile");
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login/);
    // The FAQs are open to anyone, logged in or not.
    await page.goto("/help");
    await openTab(page, "FAQs");
    await expect(page.getByRole("heading", { name: "Questions and answers" })).toBeVisible();
  });
});

test.describe("Profile", () => {
  test("edit name, UPI ID and player types; a bad UPI ID is refused; UPI shows masked", async ({ as }) => {
    const me = newPerson("Profile Tester");
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${me.auth}'`);
    const page = await as(me);
    await page.goto("/profile");
    await openFold(page, "Your Details");
    await page.getByLabel("Name", { exact: true }).fill("Profile Tester " + uid());
    await page.getByRole("textbox", { name: /UPI ID/ }).fill("not a upi id");
    await press(page, "Save changes");
    await expect(page.locator("[role=alert]:not(#__next-route-announcer__)")).toContainText("UPI ID");
    await page.getByRole("textbox", { name: /UPI ID/ }).fill("tester@okhdfc");
    await page.getByRole("button", { name: "Bowler", exact: true }).click();
    await page.getByRole("button", { name: "Wicket-keeper", exact: true }).click();
    await press(page, "Save changes");
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    expect(sqlValue(`select array_to_string(player_types, ',') from profiles where auth_user_id = '${me.auth}'`)).toBe("bowler,wicket_keeper");
    await page.reload();
    await expect(page.getByText(/Bowler/).first()).toBeVisible();
  });

  // Owner, 28 Dec 2026: WhatsApp takes about 4 seconds to accept the message; nobody should stare at a button for that long.
  test("login: the code screen comes at once; a refusal brings him back to his number with the reason", async ({ as }) => {
    const page = await as(null);
    let answer: "wait" | "refuse" = "wait", let_go = () => {};
    await page.route("**/auth/v1/otp**", async (route) => {
      await new Promise<void>((done) => { let_go = done; });
      if (answer === "wait") return route.fulfill({ json: { message_id: "x" } });
      return route.fulfill({ status: 429, json: { code: "over_request_rate_limit", error_code: "over_request_rate_limit", msg: "Too many" } });
    });
    const woken = page.waitForRequest((r) => r.method() === "GET" && r.url().endsWith("/api/auth/send-sms"));
    await page.goto("/login");
    await page.getByLabel("Mobile number").fill("98123 45670");
    expect((await (await woken).response())!.status()).toBe(204);
    await page.getByRole("button", { name: "Send code on WhatsApp" }).click();
    const code = page.getByLabel(/Enter the code sent to/), status = page.getByTestId("code-status");
    await expect(code).toBeFocused();
    await expect(status).toHaveText("Sending your code to WhatsApp");
    await expect(page.getByRole("button", { name: /Resend/ })).toBeDisabled();
    await code.fill("123456");
    await expect(page.getByRole("button", { name: "Log in" })).toBeDisabled();
    let_go();
    await expect(status).toContainText("Code sent. Check WhatsApp");
    await expect(page.getByRole("button", { name: "Log in" })).toBeEnabled();

    // He changes the number while it's still going out: the old answer doesn't move him.
    await page.getByRole("button", { name: "Change number" }).click();
    await page.getByRole("button", { name: "Send code on WhatsApp" }).click();
    await expect(status).toHaveText("Sending your code to WhatsApp");
    answer = "refuse";
    await page.getByRole("button", { name: "Change number" }).click();
    let_go();
    await page.waitForTimeout(600);
    await expect(page.getByLabel("Mobile number")).toHaveValue("98123 45670");
    await expect(page.locator("form [role=alert]")).toHaveCount(0);

    // Refused: back at the number, with why.
    await page.getByRole("button", { name: "Send code on WhatsApp" }).click();
    await expect(code).toBeVisible();
    let_go();
    await expect(page.locator("form [role=alert]")).toHaveText("Too many attempts. Please wait a few minutes and try again.");
    await expect(page.getByLabel("Mobile number")).toHaveValue("98123 45670");
  });

  test("profile photo: pick, crop, a failed save and Try Again, view it large, then remove", async ({ as }) => {
    const me = newPerson("Photo Tester");
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${me.auth}'`);
    const page = await as(me);
    await page.goto("/profile");
    await page.locator("#profile-photo").setInputFiles(path.join(__dirname, "..", "fixtures", "photo.jpg"));
    await expect(page.getByRole("dialog")).toBeVisible();
    // Zoom, drag the photo sideways and down, Reset, then zoom and drag again.
    const area = page.getByTestId("crop-area");
    await expect(area.locator("img")).toBeVisible();
    const box = (await area.boundingBox())!;
    const dragBy = async (dx: number, dy: number) => {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy, { steps: 6 });
      await page.mouse.up();
    };
    const imgPos = () => area.locator("img").evaluate((el) => getComputedStyle(el).transform);
    await page.getByLabel("Zoom").fill("2");
    const before = await imgPos();
    await dragBy(40, 30);
    await expect.poll(imgPos).not.toBe(before);
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page.getByLabel("Zoom")).toHaveValue("1");
    await page.getByLabel("Zoom").fill("1.5");
    await dragBy(-30, -20);
    // The connection drops: it says so, and Try Again sends the same photo (owner, 28 Dec 2026).
    await page.route("**/storage/v1/object/avatars/**", (r) => (r.request().method() === "POST" ? r.abort("internetdisconnected") : r.continue()));
    await page.getByRole("button", { name: "Use photo" }).click();
    const saving = page.getByTestId("photo-saving");
    await expect(saving).toContainText("Not Saved");
    await expect(saving).toContainText("Nothing has changed yet");
    await page.unroute("**/storage/v1/object/avatars/**");
    await saving.getByRole("button", { name: "Try Again" }).click();
    await expect(saving).toContainText("Photo Updated");
    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 15_000 });
    await expect.poll(() => sqlValue(`select coalesce(avatar_url, '') from profiles where auth_user_id = '${me.auth}'`)).toContain("/avatars/");
    // Tap it: it opens large, with Remove and Change Photo below.
    await page.getByRole("button", { name: "View your photo" }).click();
    const view = page.getByTestId("photo-view");
    await expect(view.getByRole("img", { name: "Photo Tester's photo" })).toBeVisible();
    // The photo stays open under the phone's own menu; a picked photo goes to the crop window (owner, 28 Dec 2026).
    const chooser = page.waitForEvent("filechooser");
    await view.getByLabel("Change Photo").click();
    const picker = await chooser;
    await expect(view).toBeVisible();
    await picker.setFiles(path.join(__dirname, "..", "fixtures", "photo.jpg"));
    await expect(view).toHaveCount(0);
    await expect(page.getByTestId("crop-area")).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "View your photo" }).click();
    await page.keyboard.press("Escape");
    await expect(view).toHaveCount(0);
    await page.getByRole("button", { name: "View your photo" }).click();
    await view.getByRole("button", { name: "Remove" }).click();
    await expect(view).toHaveCount(0);
    await expect.poll(() => sqlValue(`select avatar_url is null from profiles where auth_user_id = '${me.auth}'`)).toBe("t");
  });

  test("dark mode can be switched and stays after reload", async ({ as }) => {
    const page = await as("olivia");
    await page.goto("/profile");
    await openFold(page, "Appearance");
    await page.getByRole("radio", { name: "Night" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("delete account: someone in no team is erased at once and can sign up again after 30 days", async ({ as }) => {
    const me = newPerson("Short Stay");
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${me.auth}'`);
    const page = await as(me);
    // Logged in a while ago: deleting needs a fresh WhatsApp code first.
    sql(`update auth.users set last_sign_in_at = now() - interval '1 hour' where id = '${me.auth}'`);
    await page.goto("/profile");
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("link", { name: "Delete account" }).click();
    await expect(page.getByRole("button", { name: "Delete my account" })).toHaveCount(0);
    await expect(page.getByText(/send a code on WhatsApp to your registered number/)).toContainText(me.phone.slice(-4));
    await press(page, "Send code on WhatsApp");
    await page.getByLabel(/Enter the code we just sent/).fill("111111");
    await press(page, "Confirm");
    await expect(page.getByText("That code didn't work.")).toBeVisible();
    await page.getByLabel(/Enter the code we just sent/).fill("123456");
    await press(page, "Confirm");
    await expect(page.getByText(/Confirmed it's you/)).toBeVisible();
    await press(page, "Delete my account"); // without the tick: refused by the browser
    await expect(page).toHaveURL(/\/profile\/delete/);
    await page.getByRole("checkbox").check();
    await press(page, "Delete my account");
    await expect(page).toHaveURL(/\/login\?deleted=1/);
    await expect(page.getByRole("status")).toContainText("deleted");
    expect(sqlValue(`select count(*) from auth.users where id = '${me.auth}'`)).toBe("0");
    expect(sqlValue(`select count(*) from profiles where phone = '${me.phone}'`)).toBe("0");

    // Same number straight away: refused for 30 days (security round, group 2).
    await page.getByLabel("Mobile number").fill(me.phone.slice(2));
    await press(page, "Send code on WhatsApp");
    await expect(page.getByRole("alert").filter({ hasText: "can't send a code to this number" })).toBeVisible();

    // 30 days later: a fresh start.
    sql(`update held_numbers set until = now() - interval '1 second' where fingerprint = phone_fingerprint('${me.phone}')`);
    await press(page, "Send code on WhatsApp");
    await page.getByPlaceholder("••••••").fill("123456");
    await press(page, "Log in");
    await expect(page).toHaveURL(/\/welcome/);
  });

  test("delete account: a captain must hand over first", async ({ as }) => {
    const page = await as("kabir");
    await page.goto("/profile/delete");
    await expect(page.getByText("First hand over captaincy of:")).toBeVisible();
    await expect(page.getByRole("button", { name: /Delete my account|Request deletion/ })).toHaveCount(0);
  });

  test("delete account: the database refuses without a fresh code", async () => {
    const me = newPerson("Old Login");
    sql(`update auth.users set last_sign_in_at = now() - interval '1 hour' where id = '${me.auth}'`);
    await expect(rpc(me, "request_account_deletion")).rejects.toThrow(/Confirm it's you/);
    expect(sqlValue(`select count(*) from auth.users where id = '${me.auth}'`)).toBe("1");
  });

  test("delete account: someone who owes waits, and can keep their account", async ({ as }) => {
    sql(`update profiles set deletion_requested_at = null where auth_user_id = '${PEOPLE.rahul.auth}'`);
    sql(`update auth.users set last_sign_in_at = now() where id = '${PEOPLE.rahul.auth}'`); // just confirmed
    const page = await as("rahul");
    await page.goto("/profile/delete");
    await expect(page.getByText(/You owe/).first()).toBeVisible();
    await page.getByRole("checkbox").check();
    await press(page, "Request deletion");
    await expect(page.getByText(/Deletion requested on/)).toBeVisible();
    expect(sqlValue(`select deleted_at is null and deletion_requested_at is not null from profiles where auth_user_id = '${PEOPLE.rahul.auth}'`)).toBe("t");
    await press(page, "Keep my account");
    await expect(page.getByRole("button", { name: "Request deletion" })).toBeVisible();
    expect(sqlValue(`select deletion_requested_at is null from profiles where auth_user_id = '${PEOPLE.rahul.auth}'`)).toBe("t");
  });

  void confirm;
});

test.describe("Login details: number and email", () => {
  test("a WhatsApp player adds an email, confirms it from the link, and sees Verified on both", async ({ as }) => {
    const me = newPerson("Email Adder");
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${me.auth}'`);
    const page = await as(me);
    await page.goto("/profile");
    await openFold(page, "Login Details");
    const number = page.locator("div").filter({ hasText: /^Mobile number/ }).first();
    await expect(number.getByText("Verified")).toBeVisible();
    await expect(page.getByText("Not added yet")).toBeVisible();

    const email = `adder.${uid()}@example.com`;
    await page.getByRole("button", { name: "Add & verify" }).click();
    await page.getByLabel("Your email").fill(email);
    await press(page, "Send link");
    await expect(page.getByText(new RegExp(`We sent a link to ${email.replace(/\./g, "\\.")}`))).toBeVisible();

    // Tapping the link in the email.
    await page.goto(`/auth/confirm?token_hash=e2e-${me.auth}&type=email_change&next=/profile`);
    await expect(page).toHaveURL(/\/email-confirmed\?status=confirmed/);
    await expect(page.getByText("Thank you for confirming")).toBeVisible();
    await expect(page.getByText(/Your email has been changed/)).toBeVisible();
    await page.getByRole("link", { name: "Open CricSplit" }).click();
    await expect(page).toHaveURL(/\/profile$/);
    await openFold(page, "Login Details");
    await expect(page.getByText(email)).toBeVisible();
    await expect(page.getByText("Verified")).toHaveCount(2);
    expect(sqlValue(`select email || '|' || (email_confirmed_at is not null) from auth.users where id = '${me.auth}'`)).toBe(`${email}|true`);
  });

  test("changing an email that's already confirmed (e.g. Google) needs both links, and says so", async ({ as }) => {
    const me = newPerson("Email Changer");
    const old = `google.${uid()}@example.com`;
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${me.auth}'`);
    sql(`update auth.users set email = '${old}', email_confirmed_at = now() where id = '${me.auth}'`);
    const page = await as(me);
    await page.goto("/profile");
    await openFold(page, "Login Details");

    const next = `new.${uid()}@example.com`;
    const emailRow = page.locator("div.p-4").filter({ hasText: /^Email/ });
    await emailRow.getByRole("button", { name: "Change" }).click();
    await page.getByLabel("New email").fill(next);
    await press(page, "Send link");
    await expect(page.getByText(/we sent two links/i)).toBeVisible();
    await expect(page.getByText(/Tap both within an hour to finish/)).toBeVisible();

    // "Send the links again" really sends: it asks for the same new email again, which starts over.
    sql(`update auth.users set email_change_confirm_status = 1 where id = '${me.auth}'`);
    await emailRow.getByRole("button", { name: "Send the links again" }).click();
    await expect(page.getByText(/Sent again: two new links/)).toBeVisible();
    expect(sqlValue(`select email_change || '|' || email_change_confirm_status from auth.users where id = '${me.auth}'`)).toBe(`${next}|0`);

    // Supabase's own link style reports the first step in the address.
    await page.goto(`/auth/confirm?message=${encodeURIComponent("Confirmation link accepted. Please proceed to confirm link sent to the other email")}&next=/profile`);
    await expect(page).toHaveURL(/\/email-confirmed\?status=half/);
    await expect(page.getByText(/One more step/)).toBeVisible();

    // The first link: accepted, but the email hasn't changed yet.
    await page.goto(`/auth/confirm?token_hash=e2e-${me.auth}&type=email_change&next=/profile`);
    await expect(page).toHaveURL(/\/email-confirmed\?status=half/);
    await expect(page.getByText("Thank you for confirming")).toBeVisible();
    await expect(page.getByText(/One more step: tap the link we sent to your other email/)).toBeVisible();
    expect(sqlValue(`select email from auth.users where id = '${me.auth}'`)).toBe(old);

    // The second link finishes it, tapped in a mail app's browser where nobody is logged in:
    // a thank-you page, no WhatsApp login, and the link doesn't log that browser in.
    const mailApp = await as(null);
    await mailApp.goto(`/auth/confirm?token_hash=e2e-${me.auth}&type=email_change&next=/profile`);
    await expect(mailApp).toHaveURL(/\/email-confirmed\?status=confirmed/);
    await expect(mailApp.getByText(/Your email has been changed/)).toBeVisible();
    expect(sqlValue(`select email from auth.users where id = '${me.auth}'`)).toBe(next);
    await mailApp.goto("/profile");
    await expect(mailApp).toHaveURL(/\/login/);

    // Back in the app, Profile shows the new email.
    await page.goto("/profile");
    await openFold(page, "Login Details");
    await expect(page.getByText(next)).toBeVisible();
  });

  test("an email that's already used, or an expired link, gets a clear message", async ({ as }) => {
    const owner = newPerson("Email Owner");
    const taken = `taken.${uid()}@example.com`;
    sql(`update auth.users set email = '${taken}', email_confirmed_at = now() where id = '${owner.auth}'`);
    const me = newPerson("Email Second");
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${me.auth}'`);
    const page = await as(me);
    await page.goto("/profile");
    await openFold(page, "Login Details");
    await page.getByRole("button", { name: "Add & verify" }).click();
    await page.getByLabel("Your email").fill(taken);
    await press(page, "Send link");
    await expect(page.getByText("That email already belongs to another CricSplit account.")).toBeVisible();

    // The same Gmail inbox written another way counts as the same email (1 Jan 2027).
    const box = `same${uid()}`;
    sql(`update auth.users set email = '${box}@gmail.com' where id = '${owner.auth}'`);
    await page.getByLabel("Your email").fill(`${box.slice(0, 3)}.${box.slice(3)}+two@gmail.com`);
    await press(page, "Send link");
    await expect(page.getByText("That email already belongs to another CricSplit account.")).toBeVisible();
    expect(sqlValue(`select coalesce(email_change, '') from auth.users where id = '${me.auth}'`)).toBe("");

    await page.goto(`/auth/confirm?token_hash=e2e-${me.auth}&type=email_change&next=/profile`);
    await expect(page).toHaveURL(/\/email-confirmed\?status=expired/);
    await expect(page.getByText("This link has expired")).toBeVisible();
  });

  test("teammates and the captain never see a player's email", async ({ as }) => {
    const mail = `private.${uid()}@example.com`;
    sql(`update auth.users set email = '${mail}', email_confirmed_at = now() where id = '${PEOPLE.neha.auth}'`);
    const team = sqlValue("select id from teams where name = 'Office XI'");
    for (const who of ["amandeep", "rahul", "admin"] as const) {
      const page = await as(who);
      for (const path of [`/teams/${team}/players`, `/teams/${team}`, "/admin/players?q=Neha"]) {
        const body = (await (await page.goto(path))?.text()) ?? "";
        expect(body, `${who} sees Neha's email on ${path}`).not.toContain(mail);
      }
      // The admin sees it masked, with its Verified tick.
      if (who === "admin") {
        const row = page.locator("li[data-player]").filter({ hasText: "Neha Kapoor" }).first();
        await row.getByRole("button", { name: "Manage Neha Kapoor" }).click();
        await expect(row.getByText("pr••••@example.com")).toBeVisible();
      }
    }
  });
});
