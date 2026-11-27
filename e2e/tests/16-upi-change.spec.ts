import { expect, makeTeam, newPerson, PEOPLE, press, rpc, sql, sqlValue, test, uid } from "./helpers";

const alertOn = (page: import("@playwright/test").Page) => page.locator("[role=alert]:not(#__next-route-announcer__)").first();

test.describe("Account safety: UPI ID (G1)", () => {
  test("changing a saved UPI ID needs a WhatsApp code; players are warned on the Pay screen for 48 hours", async ({ as }) => {
    // A captain who collects, with a UPI ID (the first one needs no code), and Rahul who owes him.
    const cap = newPerson("Upi Keeper");
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${cap.auth}'`);
    await rpc(cap, "update_my_profile", { p_full_name: "Upi Keeper", p_upi_id: "keeper@okaxis" });
    const { team, ids } = await makeTeam(cap, "Upi Guard " + uid(), [{ name: "Rahul Sharma", phone: PEOPLE.rahul.phone }]);
    const capId = sqlValue(`select id from profiles where auth_user_id = '${cap.auth}'`);
    const m = await rpc<string>(cap, "create_match", {
      p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Guard FC", p_venue: "Test Ground",
      p_players: [capId, ids["Rahul Sharma"]],
    });
    await rpc(cap, "save_expense", { p_expense: null, p_match: m, p_amount_paise: 60000, p_category: "ground", p_description: null, p_paid_by: capId, p_split_type: "all", p_sharers: [] });
    await rpc(cap, "finalize_match", { p_match: m });

    const rahul = await as("rahul");
    await rahul.goto(`/teams/${team}/pay`);
    await expect(rahul.getByLabel("Amount to pay")).toHaveValue("300");
    await expect(rahul.getByText("UPI ID changed recently")).toHaveCount(0);

    // The captain logged in an hour ago and changes his UPI ID on Profile.
    const page = await as(cap);
    sql(`update auth.users set last_sign_in_at = now() - interval '1 hour' where id = '${cap.auth}'`);
    await page.goto("/profile");
    const box = page.getByRole("textbox", { name: /UPI ID/ });
    await expect(box).toHaveValue("keeper@okaxis");
    await expect(page.getByText(/needs a WhatsApp code/)).toHaveCount(0);
    await box.fill("keeper.new@okaxis");
    await expect(page.getByText(/Changing your UPI ID needs a WhatsApp code/)).toBeVisible();
    // Saving without the code: the database refuses, whatever the screen does.
    await press(page, "Save changes");
    await expect(alertOn(page)).toContainText("Confirm it's you first");
    expect(sqlValue(`select upi_id from profiles where id = '${capId}'`)).toBe("ke••••@okaxis");
    expect(sqlValue(`select upi_changed_at is null from profiles where id = '${capId}'`)).toBe("t");
    await expect(rpc(cap, "update_my_profile", { p_full_name: "Upi Keeper", p_upi_id: "thief@ybl" })).rejects.toThrow(/Confirm it's you/);

    // Code on WhatsApp, then save. Enter in the code box checks the code (doesn't submit the details form).
    await press(page, "Send code on WhatsApp");
    const code = page.getByLabel("Enter the code to change your UPI ID");
    await code.fill("123456");
    await code.press("Enter");
    await expect(page.getByText("Confirmed it's you. Save within 10 minutes.")).toBeVisible();
    await expect(box).toHaveValue("keeper.new@okaxis");
    await press(page, "Save changes");
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    expect(sqlValue(`select upi_changed_at > now() - interval '5 minutes' from profiles where id = '${capId}'`)).toBe("t");
    expect(sqlValue(`select count(*) from audit_log where actor_id = '${capId}' and action = 'upi_changed'`)).toBe("1");
    // The notice was taken and tried at once (WhatsApp template and email aren't set up in tests).
    expect(sqlValue(`select count(*) from account_notices where player_id = '${capId}' and claimed_at is null`)).toBe("0");
    expect(sqlValue(`select string_agg(channel || ':' || status, ',' order by id) from message_log
                     where player_id = '${capId}' and template = 'account_changed'`)).toBe("whatsapp:skipped,email:skipped");

    // Rahul is told to check before paying; the payment link carries the new ID.
    await rahul.reload();
    await expect(rahul.getByText("UPI ID changed recently")).toBeVisible();
    await rahul.getByRole("radiogroup", { name: "Pay with" }).getByRole("radio", { name: "Google Pay" }).click();
    await expect(rahul.getByRole("link", { name: /^Make Payment/ })).toHaveAttribute("href", /pa=keeper\.new%40okaxis/);
    // After 48 hours the warning goes.
    sql(`update profiles set upi_changed_at = now() - interval '49 hours' where id = '${capId}'`);
    await rahul.reload();
    await expect(rahul.getByLabel("Amount to pay")).toHaveValue("300");
    await expect(rahul.getByText("UPI ID changed recently")).toHaveCount(0);

    // Only changing his name needs no code.
    sql(`update auth.users set last_sign_in_at = now() - interval '1 hour' where id = '${cap.auth}'`);
    await page.reload();
    await page.getByLabel("Name", { exact: true }).fill("Upi Keeper Two");
    await press(page, "Save changes");
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();

    // The admin sees it in Activity, without the UPI IDs.
    const admin = await as("admin");
    await admin.goto("/admin/activity");
    await expect(admin.getByText("Changed their UPI ID (confirmed with a WhatsApp code)").first()).toBeVisible();
    const body = await admin.content();
    expect(body).not.toContain("keeper.new@okaxis");
  });
});
