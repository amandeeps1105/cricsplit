import type { Page } from "@playwright/test";
import { confirm, expect, makeTeam, newPerson, PEOPLE, press, rpc, sql, sqlValue, test, uid } from "./helpers";

/** Everything the browser received for a page: the HTML and the app data inside it. */
async function everythingSent(page: Page, path: string) {
  const res = await page.goto(path);
  return (await res?.text()) ?? "";
}
const realUpis = ["amandeep@okhdfc", "vikram@okaxis", "rahul@ybl", "kabir@oksbi", "neha@okicici"];
const fullPhones = ["919000000001", "919000000002", "919000000003", "919000000005", "919000000007", "9000000002", "9000000003", "9000000007"];
const officeXI = () => sqlValue("select id from teams where name = 'Office XI'");
const infosysMatch = () => sqlValue("select m.id from matches m join teams t on t.id = m.team_id where t.name = 'Office XI' and m.opponent = 'Infosys'");

test.describe("Privacy", () => {
  test("a player never receives teammates' phone numbers or UPI IDs, not even hidden in the page", async ({ as }) => {
    const page = await as("rahul");
    for (const path of [`/teams/${officeXI()}`, `/teams/${officeXI()}/players`, `/matches/${infosysMatch()}`, `/teams/${officeXI()}/pay`, "/dashboard"]) {
      const body = await everythingSent(page, path);
      for (const phone of fullPhones.filter((p) => !p.endsWith("03"))) expect(body, `${path} leaks ${phone}`).not.toContain(phone);
      // On the Pay screen the treasurer's real ID is inside the UPI payment link (the UPI app needs it); nobody else's.
      const allowed = path.endsWith("/pay") ? ["vikram@okaxis"] : [];
      for (const upi of realUpis.filter((u) => !allowed.includes(u))) expect(body, `${path} leaks ${upi}`).not.toContain(upi);
    }
    // ...and even there it's only in the link, never shown as text.
    await page.goto(`/teams/${officeXI()}/pay`);
    await expect(page.getByText("vikram@okaxis")).toHaveCount(0);
    await expect(page.getByText("vi••••@okaxis")).toBeVisible();
  });

  test("the admin sees phone numbers and UPI IDs only masked", async ({ as }) => {
    const page = await as("admin");
    for (const path of [`/admin?q=Rahul`, `/admin?team=${officeXI()}`]) {
      const body = await everythingSent(page, path);
      for (const phone of fullPhones) expect(body, `${path} leaks ${phone}`).not.toContain(phone);
      for (const upi of realUpis) expect(body, `${path} leaks ${upi}`).not.toContain(upi);
    }
    await page.goto("/admin?q=Rahul");
    await expect(page.getByText(/\+91 •+ •\d{4}/).first()).toBeVisible();
  });

  test("people outside a team can't open its pages; players can't open the treasurer's page", async ({ as }) => {
    const olivia = await as("olivia");
    expect((await olivia.goto(`/teams/${officeXI()}`))?.status()).toBe(404);
    expect((await olivia.goto(`/matches/${infosysMatch()}`))?.status()).toBe(404);
    expect((await olivia.goto(`/teams/${officeXI()}/players`))?.status()).toBe(404);
    expect((await olivia.goto("/admin"))?.status()).toBe(404);

    const rahul = await as("rahul");
    await rahul.goto(`/teams/${officeXI()}/payments`);
    await expect(rahul).toHaveURL(new RegExp(`/teams/${officeXI()}/pay$`));
  });

  test("the database refuses the same things if someone skips the app", async () => {
    // A player asking the database directly for phone numbers, UPI IDs or another team's data.
    await expect(rpc("rahul", "team_roster", { p_team: sqlValue("select id from teams where name = 'Weekend Warriors'") })).rejects.toThrow(/not in this team/i);
    const roster = await rpc<{ full_name: string; phone: string | null; upi_id: string | null }[]>("rahul", "team_roster", { p_team: officeXI() });
    for (const r of roster.filter((x) => x.full_name !== "Rahul Sharma" && !["Amandeep Singh", "Vikram Rao"].includes(x.full_name))) {
      expect(r.phone, `${r.full_name}'s phone`).toBeNull();
      expect(r.upi_id, `${r.full_name}'s UPI`).toBeNull();
    }
    const res = await fetch(`http://localhost:54321/rest/v1/profiles?select=phone,upi_enc`, {
      headers: { authorization: `Bearer ${(await import("./helpers")).tokenFor("rahul")}` },
    });
    expect([401, 403], "reading phone numbers straight from the table").toContain(res.status);
    await expect(rpc("rahul", "admin_teams")).rejects.toThrow(/admin/i);
    await expect(rpc("rahul", "write_off_dues", { p_team: officeXI(), p_player: sqlValue(`select id from profiles where full_name = 'Sunil Verma'`), p_reason: "x" })).rejects.toThrow(/captain/i);
  });
});

test.describe("Admin", () => {
  test("rename a team, change its captain and fix a player's name", async ({ as }) => {
    const { team } = await makeTeam("kabir", "Admin Team " + uid(), [{ name: "Neha Kapoor", phone: PEOPLE.neha.phone }, { name: "Typo Nmae", phone: "98444" + String(Date.now()).slice(-5) }]);
    const page = await as("admin");
    await page.goto(`/admin?team=${team}#t-${team}`);
    const card = page.locator(`#t-${team}`);
    const name = "Renamed " + uid();
    await card.getByLabel("Team name").fill(name);
    await card.getByRole("button", { name: "Save" }).click();
    await expect(card.getByText("Team renamed.")).toBeVisible();
    const nehaId = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.neha.auth}'`);
    await card.getByLabel("Captain").selectOption(nehaId);
    await press(page, "Change");
    await expect(card.getByText("Captain changed.")).toBeVisible();
    expect(sqlValue(`select name || '|' || (captain_id = '${nehaId}') from teams where id = '${team}'`)).toBe(`${name}|true`);

    await page.goto(`/admin?q=Typo+Nmae#players`);
    await page.getByRole("link", { name: "Fix details" }).first().click();
    await page.getByLabel("Name", { exact: true }).fill("Typo Name");
    await press(page, "Save");
    await expect(page.getByText("Saved.")).toBeVisible();
    expect(sqlValue(`select count(*) from profiles where full_name = 'Typo Name'`)).not.toBe("0");
  });

  test("merge a captain-added duplicate into the real account", async ({ as }) => {
    const tag = uid();
    const real = newPerson("Merge Person " + tag);
    sql(`update profiles set history_consent_at = now() where auth_user_id = '${real.auth}'`);
    await makeTeam("kabir", "Dup Team " + tag, [{ name: "Merge Person " + tag, phone: "98555" + String(Date.now()).slice(-5) }]);
    const page = await as("admin");
    await page.goto(`/admin?q=Merge+Person+${tag}#players`);
    const rows = page.locator("li").filter({ hasText: "Merge Person " + tag });
    await rows.filter({ hasText: "Logs in by number" }).first().getByRole("link", { name: "Keep this one" }).click();
    // Second tap straight away, before the page has caught up: both picks must stick.
    await page.locator("li").filter({ hasText: "Merge Person " + tag }).filter({ hasText: "Not registered" }).first().getByRole("link", { name: "Merge this one" }).click();
    await confirm(page, "Merge accounts", "Merge");
    await expect(page.getByText("Merged. Everything is now on this player.")).toBeVisible();
    expect(sqlValue(`select count(*) from profiles where full_name = 'Merge Person ${tag}'`)).toBe("1");
    expect(sqlValue(`select count(*) from team_members tm join teams t on t.id = tm.team_id join profiles p on p.id = tm.player_id
      where t.name = 'Dup Team ${tag}' and p.auth_user_id = '${real.auth}'`)).toBe("1");
  });

  test("delete a player's account on request, and delete a test team", async ({ as }) => {
    const tag = uid();
    const leaver = newPerson("Email Leaver " + tag);
    const { team } = await makeTeam("kabir", "Junk Team " + tag);
    const page = await as("admin");
    await page.goto(`/admin?q=Email+Leaver+${tag}#players`);
    await confirm(page, "Delete account", "Delete");
    await expect.poll(() => sqlValue(`select count(*) from auth.users where id = '${leaver.auth}'`)).toBe("0");

    await page.goto(`/admin?team=${team}#t-${team}`);
    await confirm(page, "Delete this team", "Delete for good");
    await expect.poll(() => sqlValue(`select count(*) from teams where id = '${team}'`)).toBe("0");
  });
});
