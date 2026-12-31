import { PDFDocument } from "pdf-lib";
import { expect, openMore, PC, PEOPLE, sql, sqlValue, test, fits } from "./helpers";

const finalized = () => sqlValue(`select m.id from matches m join teams t on t.id = m.team_id
  where t.name = 'Office XI' and m.status = 'finalized' order by m.match_date desc limit 1`);

test.describe("Match PDF", () => {
  test("the admin downloads a match PDF; its QR code opens a summary anyone can check", async ({ as }) => {
    const match = finalized();
    const page = await as("admin");
    await page.goto(`/matches/${match}`);
    await openMore(page);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download match PDF" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^CricSplit-CS-\d{4}-\d{5}-Office-XI-.*\.pdf$/);
    const bytes = await (await file.createReadStream()).toArray();
    const pdf = await PDFDocument.load(Buffer.concat(bytes));
    const ref = sqlValue("select ref from match_statements order by id desc limit 1");
    expect(pdf.getTitle()).toBe(`CricSplit statement ${ref}`);
    const token = sqlValue("select token from match_statements order by id desc limit 1");

    // Anyone, not logged in: genuine, summary only.
    const anyone = await as(null);
    await anyone.goto(`/check/${token}`);
    await expect(anyone.getByText("Genuine CricSplit statement")).toBeVisible();
    await expect(anyone.getByText(ref)).toBeVisible();
    await expect(anyone.getByText("Office XI")).toBeVisible();
    await expect(anyone.getByText(PEOPLE.rahul.name)).toHaveCount(0);
    await fits(anyone, "check-same");
    await anyone.goto("/check/this-is-not-a-real-statement-code");
    await expect(anyone.getByText("Not a CricSplit statement")).toBeVisible();
    await fits(anyone, "check-none");
    // The same summary on a computer.
    const computer = await as(null, PC);
    await computer.goto(`/check/${token}`);
    await expect(computer.locator(".site").getByText("Genuine CricSplit statement")).toBeVisible();
    await expect(computer.getByText(ref)).toBeVisible();
    await expect(computer.getByText(PEOPLE.rahul.name)).toHaveCount(0);

    await page.goto(`/admin/activity`);
    await expect(page.getByText(`Admin made a match PDF (${ref})`)).toBeVisible();
  });

  test("captains don't get it, and the admin needs a fresh code", async ({ as }) => {
    const match = finalized();
    const captain = await as("amandeep");
    await captain.goto(`/matches/${match}`);
    await openMore(captain);
    await expect(captain.getByRole("link", { name: "Report a problem with this match" })).toBeVisible();
    await expect(captain.getByText("Match PDF", { exact: true })).toHaveCount(0);
    // Posting straight to it is refused by the database.
    const res = await captain.request.post(`/api/statements/${match}`, { headers: { origin: "http://localhost:3100" }, maxRedirects: 0 });
    expect(res.status()).toBe(303);
    expect(res.headers()["location"]).toContain("pdf=");
    // From another site: refused before anything else.
    const cross = await captain.request.post(`/api/statements/${match}`, { headers: { origin: "https://evil.example" }, maxRedirects: 0 });
    expect(cross.status()).toBe(403);

    // The admin, as a player in this team, after 30 minutes: asked to confirm first.
    const adminProfile = sqlValue(`select id from profiles where auth_user_id = '${PEOPLE.admin.auth}'`);
    const team = sqlValue(`select team_id from matches where id = '${match}'`);
    sql(`insert into team_members (team_id, player_id) values ('${team}', '${adminProfile}') on conflict do nothing`);
    try {
      const admin = await as("admin");
      sql(`update auth.users set last_sign_in_at = now() - interval '40 minutes' where id = '${PEOPLE.admin.auth}'`);
      await admin.goto(`/matches/${match}`);
      await openMore(admin);
      await expect(admin.getByRole("link", { name: "Confirm it's you in Admin first" })).toBeVisible();
      await expect(admin.getByRole("button", { name: "Download match PDF" })).toHaveCount(0);
    } finally {
      sql(`delete from team_members where team_id = '${team}' and player_id = '${adminProfile}'`);
    }
  });
});
