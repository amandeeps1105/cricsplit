import { emailsTo, expect, newPerson, PC, press, sql, sqlValue, test, uid, openFold, openTab, fits } from "./helpers";
const newNumber = () => "98" + String(Date.now() + Math.floor(Math.random() * 1e5)).slice(-8);

test.describe("Account safety: email and number changes (G2-G4)", () => {
  test("adding an email needs a WhatsApp code; it can be cancelled; once confirmed it's trusted after 7 days", async ({ as }) => {
    const me = newPerson("Mail Adder");
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${me.auth}'`);
    const page = await as(me);
    sql(`update auth.users set last_sign_in_at = now() - interval '1 hour' where id = '${me.auth}'`);
    await page.goto("/profile");
    await openFold(page, "Login Details");
    const row = page.locator("#email");
    await row.getByRole("button", { name: "Add & verify" }).click();
    await expect(row.getByText(/Adding your email needs a WhatsApp code first/)).toBeVisible();
    await expect(row.getByLabel("Your email")).toHaveCount(0);
    await row.getByRole("button", { name: "Send code on WhatsApp" }).click();
    await row.getByLabel("Enter the code to change your email").fill("123456");
    await row.getByRole("button", { name: "Confirm", exact: true }).click();

    const first = `typo.${uid()}@example.com`;
    await row.getByLabel("Your email").fill(first);
    await press(page, "Send link");
    await expect(row.getByText(new RegExp(`We sent a link to ${first.replace(/\./g, "\\.")}`))).toBeVisible();
    // A typo: cancel it.
    await row.getByRole("button", { name: "Cancel change" }).click();
    await expect(row.getByText(/We sent a link to/)).toHaveCount(0);
    expect(sqlValue(`select coalesce(email_change, '') from auth.users where id = '${me.auth}'`)).toBe("");

    const email = `adder.${uid()}@example.com`;
    await row.getByRole("button", { name: "Add & verify" }).click();
    await row.getByLabel("Your email").fill(email);
    await press(page, "Send link");
    await page.goto(`/auth/confirm?token_hash=e2e-${me.auth}&type=email_change&next=/profile`);
    await expect(page).toHaveURL(/\/email-confirmed\?status=confirmed/);
    // Told at once, on the new email (the WhatsApp notice waits for Meta's template).
    await expect.poll(async () => (await emailsTo(email)).map((e) => e.subject)).toContain("Your CricSplit email was added");

    await page.goto("/profile");
    await openFold(page, "Login Details");
    await expect(page.locator("#email").getByText(/Can be used to change your number from/)).toBeVisible();
    expect(sqlValue(`select email_trusted_at > now() + interval '6 days' from login_security where auth_user_id = '${me.auth}'`)).toBe("t");
    // Not yet usable for a number change.
    await page.goto("/profile/number");
    await expect(page.getByText(/can be used for this from/)).toBeVisible();
    await expect(page.getByLabel("New mobile number")).toHaveCount(0);
  });

  test("changing number: link to the trusted email, Confirm, then a code to the new number; old number held; admin can undo", async ({ as }) => {
    const me = newPerson("Number Mover " + uid());
    const email = `mover.${uid()}@example.com`;
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${me.auth}'`);
    sql(`update auth.users set email = '${email}', email_confirmed_at = now() - interval '30 days' where id = '${me.auth}'`);
    sql(`update login_security set email_trusted_at = now() - interval '1 day' where auth_user_id = '${me.auth}'`);
    const profileId = sqlValue(`select id from profiles where auth_user_id = '${me.auth}'`);

    const page = await as(me);
    await page.goto("/profile");
    await openFold(page, "Login Details");
    await page.getByRole("link", { name: "Change" }).first().click();
    await expect(page).toHaveURL(/\/profile\/number/);
    const target = newNumber();
    await page.getByLabel("New mobile number").fill(target);
    await press(page, "Email me the link");
    await expect(page.getByText("Check your email")).toBeVisible();
    await fits(page, "number-waiting");
    // Asking for the code before confirming the link: the database refuses it.
    expect(sqlValue(`select count(*) from contact_change_requests where auth_user_id = '${me.auth}' and confirmed_at is null`)).toBe("1");

    // The email, opened in a mail app (not logged in). Opening it changes nothing.
    const mail = (await emailsTo(email)).find((e) => e.subject === "Confirm your new CricSplit number")!;
    expect(mail.text).toContain(target.slice(-5));
    const link = mail.text.match(/http\S+\/account\/confirm-change\?t=[0-9a-f]+/)![0];
    const mailApp = await as(null);
    await mailApp.goto(link);
    await expect(mailApp.getByText("Change your CricSplit number?")).toBeVisible();
    await expect(mailApp.getByText(target.slice(-4), { exact: true })).toBeVisible();
    expect(sqlValue(`select count(*) from contact_change_requests where auth_user_id = '${me.auth}' and confirmed_at is not null`)).toBe("0");
    await fits(mailApp, "confirm-waiting");
    // The same on a computer: opening changes nothing, pressing confirms. (Then taken back, to do it on the phone.)
    const computer = await as(null, PC);
    await computer.goto(link);
    await expect(computer.locator(".site").getByText(target.slice(-4), { exact: true })).toBeVisible();
    expect(sqlValue(`select count(*) from contact_change_requests where auth_user_id = '${me.auth}' and confirmed_at is not null`)).toBe("0");
    await press(computer, "Yes, Confirm the Change");
    await expect(computer.locator(".site").getByRole("heading", { name: "Confirmed" })).toBeVisible();
    expect(sqlValue(`select count(*) from contact_change_requests where auth_user_id = '${me.auth}' and confirmed_at is not null`)).toBe("1");
    sql(`update contact_change_requests set confirmed_at = null where auth_user_id = '${me.auth}'`);
    await press(mailApp, "Yes, confirm the change");
    await expect(mailApp.getByRole("heading", { name: "Confirmed" })).toBeVisible();
    await fits(mailApp, "confirm-done");

    // Back in the app: the page moves on by itself.
    await expect(page.getByText("Email confirmed.")).toBeVisible({ timeout: 15_000 });
    await press(page, "Send code on WhatsApp");
    await page.getByLabel(/Enter the code sent to/).fill("123456");
    await press(page, "Change my number");
    await expect(page).toHaveURL(/\/profile\?number=changed/);
    await expect(page.getByText(/Number changed\./)).toBeVisible();
    expect(sqlValue(`select phone from profiles where id = '${profileId}'`)).toBe(`91${target}`);
    expect(sqlValue(`select phone from auth.users where id = '${me.auth}'`)).toBe(`91${target}`);
    // Notices: the old and new number (WhatsApp, waiting for Meta's template) and the email.
    expect(sqlValue(`select string_agg(channel || ':' || status, ',' order by id) from message_log
                     where player_id = '${profileId}' and template = 'account_changed'`)).toMatch(/whatsapp:skipped,whatsapp:skipped,email:sent$/);
    expect((await emailsTo(email)).map((e) => e.subject)).toContain("Your CricSplit login number was changed");

    // The old number can't sign up for 7 days.
    const stranger = await as(null);
    await stranger.goto("/login");
    await stranger.getByLabel("Mobile number").fill(me.phone.slice(2));
    await press(stranger, "Send code on WhatsApp");
    await expect(stranger.getByText(/We can't send a code to this number right now/)).toBeVisible();
    // One number change per 7 days.
    await page.goto("/profile/number");
    await expect(page.getByText(/You can change it again from/)).toBeVisible();

    // "That wasn't me": the admin checks and undoes it.
    const admin = await as("admin");
    await admin.goto("/admin/logins");
    const item = admin.getByRole("listitem").filter({ hasText: me.name }).filter({ hasText: "changed their number" });
    await item.getByRole("button", { name: /^Undo: back to/ }).click();
    await expect(item.getByText(/Tick the box/)).toBeVisible();
    await item.getByRole("checkbox").check();
    await item.getByRole("button", { name: /^Undo: back to/ }).click();
    await expect(admin.getByRole("listitem").filter({ hasText: me.name }).filter({ hasText: "changed their number" }).getByText("Undone")).toBeVisible();
    expect(sqlValue(`select phone from auth.users where id = '${me.auth}'`)).toBe(me.phone);
    expect(sqlValue(`select phone from profiles where id = '${profileId}'`)).toBe(me.phone);
    await admin.goto("/admin/activity");
    await expect(admin.getByText("Admin undid a number change").first()).toBeVisible();
  });

  test("a code link this browser can't use (or a made-up one) gets a neutral page, never \"changed\"", async ({ as }) => {
    // Code review finding 3: anyone could type ?code=anything and see "Your email has been changed"
    // (and make the server send waiting account notices with its key; now only after a real link).
    const mailApp = await as(null);
    await mailApp.goto("/auth/confirm?code=not-for-this-browser&next=%2Fprofile");
    await expect(mailApp).toHaveURL(/\/email-confirmed\?status=done/);
    await expect(mailApp.getByText(/If you just confirmed your email, you're done/)).toBeVisible();
    await expect(mailApp.getByText(/Your email has been changed/)).toHaveCount(0);
  });

  test("a tab whose login was ended elsewhere goes to the login page with an explanation, not stuck", async ({ as }) => {
    const me = newPerson("Ended Elsewhere");
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${me.auth}'`);
    const page = await as(me);
    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
    // Another device changed the number or email: this login was signed out.
    sql(`update auth.users set raw_app_meta_data = '{"e2e_ended":"true"}' where id = '${me.auth}'`);
    await page.goto("/profile");
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/auth/ended");
    await expect(page).toHaveURL(/\/login\?ended=1/);
    await expect(page.getByText(/You were logged out here/)).toBeVisible();
  });

  test("Help and the privacy notice explain number, email and UPI ID changes", async ({ as }) => {
    const page = await as(null);
    await page.goto("/help");
    await openTab(page, "FAQs");
    await expect(page.getByText("How do I change my number?")).toBeVisible();
    await expect(page.getByText("Someone changed my number, email or UPI ID. What do I do?")).toBeVisible();
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: "Keeping your account safe" })).toBeVisible();
    await expect(page.getByText(/your old number can't be used on CricSplit for 7 days/)).toBeVisible();
  });

  test("no email yet: the number screen says to add and verify one first", async ({ as }) => {
    const me = newPerson("No Mail");
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${me.auth}'`);
    const page = await as(me);
    await page.goto("/profile/number");
    await expect(page.getByText(/add & verify your email/i)).toBeVisible();
    await expect(page.getByLabel("New mobile number")).toHaveCount(0);
  });
});
