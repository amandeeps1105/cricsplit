import type { Page } from "@playwright/test";
import sharp from "sharp";
import { expect, makeTeam, newPerson, openTab, PEOPLE, press, rpc, sqlValue, submitButton, test, toStep2, uid } from "./helpers";

/**
 * The same payment used twice (owner, 2 Jan 2027): the same screenshot saved again, or a UTR or CricSplit code of another payment.
 * The captain is warned, in the check box and above Approve. Never refused: that stays his decision.
 */
const pid = (auth: string) => sqlValue(`select id from profiles where auth_user_id = '${auth}'`);

/** A made-up receipt. Each digit is a block of its own, so two receipts really look different. */
function receipt() {
  const digits = Array.from({ length: 12 }, () => 1 + Math.floor(Math.random() * 9));
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="2280"><rect width="1080" height="2280" fill="#fff"/><circle cx="540" cy="360" r="60" fill="#1a73e8"/>
    ${digits.map((d, i) => `<rect x="${120 + i * 70}" y="${1200 - d * 40}" width="40" height="${d * 40}" fill="#222"/>`).join("")}</svg>`);
}
const asPhone = async (svg: Buffer) => ({ name: "Screenshot.png", mimeType: "image/png", buffer: await sharp(svg).png().toBuffer() });
/** The same picture after WhatsApp: smaller, a JPG, other bytes. */
const asWhatsApp = async (svg: Buffer) => ({ name: "IMG-WA0001.jpg", mimeType: "image/jpeg", buffer: await sharp(svg).resize({ height: 1600 }).jpeg({ quality: 70 }).toBuffer() });

async function teamOfTwo() {
  const ammy = newPerson(`Ammy ${uid()}`), karan = newPerson(`Karan ${uid()}`);
  const { team, ids } = await makeTeam("amandeep", "Twice Test " + uid(), [ammy, karan].map((p) => ({ name: p.name, phone: p.phone })));
  const me = pid(PEOPLE.amandeep.auth);
  const m = await rpc<string>("amandeep", "create_match", {
    p_team: team, p_match_date: new Date().toISOString().slice(0, 10), p_opponent: "Twice FC", p_venue: "Test Ground", p_players: [me, ids[ammy.name], ids[karan.name]],
  });
  await rpc("amandeep", "save_expense", { p_expense: null, p_match: m, p_amount_paise: 90000, p_category: "ground", p_description: null, p_paid_by: me, p_split_type: "all", p_sharers: [] });
  await rpc("amandeep", "finalize_match", { p_match: m });
  return { team, ammy, karan, ammyId: ids[ammy.name], karanId: ids[karan.name] };
}
async function submitWith(page: Page, team: string, proof: { file: Awaited<ReturnType<typeof asPhone>> } | { utr: string }) {
  await page.goto(`/teams/${team}/pay`);
  await toStep2(page);
  await page.getByRole("radiogroup", { name: "How did you pay?" }).getByRole("radio", { name: "Google Pay" }).click();
  if ("file" in proof) {
    await page.getByTestId("proof-input").first().setInputFiles(proof.file);
    await expect(page.getByTestId("proof-done")).toBeVisible();
  } else {
    await page.getByRole("button", { name: /UTR/ }).first().click();
    await page.locator("input[name=utr]").fill(proof.utr);
  }
  await submitButton(page).click();
  // Saved, not only shown: on a slow connection the captain's page would open too early.
  await expect.poll(() => sqlValue(`select count(*) from payments where team_id = '${team}' and status = 'claimed'`), { timeout: 20_000 }).toBe("1");
}

test("recording: the same screenshot from another phone gets a warning, another receipt doesn't, and he can still record it", async ({ as }) => {
  const { team, ammy, karanId } = await teamOfTwo();
  const first = receipt();
  await submitWith(await as(ammy), team, { file: await asPhone(first) });
  const cap = await as("amandeep");
  await cap.goto(`/teams/${team}/payments`);
  // A first payment: nothing to say about it.
  await expect(cap.getByText(ammy.name).first()).toBeVisible();
  await expect(cap.getByTestId("payment-doubt")).toHaveCount(0);
  await openTab(cap, "Record");
  const form = cap.locator("form", { has: cap.locator("button", { hasText: "Record payment" }) });
  await form.getByRole("radio", { name: "UPI" }).click();
  await form.getByLabel("Player", { exact: true }).selectOption(karanId);
  await form.getByLabel("Amount", { exact: true }).fill("120");
  const box = cap.getByTestId("confirm-box");

  await form.getByTestId("proof-input").setInputFiles(await asPhone(receipt()));
  await expect(form.getByTestId("proof-done")).toBeVisible();
  await press(cap, "Record payment");
  await expect(box.getByRole("button", { name: "Yes, record it" })).toBeVisible();
  await expect(box.getByRole("note")).toHaveCount(0);
  await press(cap, "Go back");

  await form.getByRole("button", { name: "Remove" }).click();
  await form.getByTestId("proof-input").setInputFiles(await asWhatsApp(first));
  await expect(form.getByTestId("proof-done")).toBeVisible();
  await press(cap, "Record payment");
  await expect(box.getByRole("note")).toHaveText(new RegExp(`^This looks like the screenshot used for ${ammy.name}'s payment \\(₹300, \\d+ \\w+\\)\\. Record it only if your bank shows this money too\\.$`));
  await press(cap, "Yes, record it");
  await expect(cap.getByText("Payment recorded.")).toBeVisible();
  expect(sqlValue(`select count(*) from payments where team_id = '${team}' and player_id = '${karanId}' and status = 'confirmed'`)).toBe("1");
});

test("In Review: a UTR the captain recorded for someone else shows above Approve", async ({ as }) => {
  const { team, ammy, karan, ammyId } = await teamOfTwo();
  const utr = `7${String(Date.now()).slice(-11)}`;
  await rpc("amandeep", "record_payment", { p_team: team, p_player: ammyId, p_amount_paise: 30000, p_direction: "in", p_method: "upi", p_paid_at: new Date().toISOString(), p_note: `Google Pay ${utr}` });
  await submitWith(await as(karan), team, { utr });
  const cap = await as("amandeep");
  await cap.goto(`/teams/${team}/payments`);
  await expect(cap.getByTestId("payment-doubt")).toHaveText(new RegExp(`^This UTR was already used for ${ammy.name}'s payment \\(₹300, \\d+ \\w+\\)\\. Check that your bank shows both before you approve\\.$`));
  await press(cap, "Approve");
  await expect.poll(() => sqlValue(`select count(*) from payments where team_id = '${team}' and status = 'confirmed' and direction = 'in'`)).toBe("2");
});
