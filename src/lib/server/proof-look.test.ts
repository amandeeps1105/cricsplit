import sharp, { type Sharp } from "sharp";
import { describe, expect, it } from "vitest";
import { redrawProof } from "./payment-proof";
import { looksSame, packLook, proofLook, unpackLook } from "./proof-look";

// Made-up receipts from shapes instead of letters, so the test needs no fonts: each digit is a block of its own.
const receipt = (digits: string, dark = false) => sharp(Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="2400"><rect width="1080" height="2400" fill="${dark ? "#101418" : "#fff"}"/>`
  + `<circle cx="540" cy="360" r="60" fill="#1a73e8"/><rect x="480" y="520" width="120" height="80" fill="${dark ? "#eee" : "#222"}"/>`
  + [...digits].map((d, i) => `<rect x="${300 + i * 40}" y="${840 - Number(d) * 3}" width="22" height="${6 + Number(d) * 3}" fill="${dark ? "#eee" : "#222"}"/>`).join("")
  + `</svg>`));
const phone = async (s: Sharp, quality = 88, long = 1600) =>
  (await redrawProof(await s.clone().resize({ width: long, height: long, fit: "inside" }).jpeg({ quality }).toBuffer()))!;
const look = async (b: Buffer) => proofLook(b);

describe("look-alike screenshots", () => {
  it.each([false, true])("the same picture from another phone, or through WhatsApp (dark: %s)", async (dark) => {
    const first = await look(await phone(receipt("412345678901", dark)));
    expect(looksSame(first, await look(await phone(receipt("412345678901", dark), 80)))).toBe(true);
    const whatsapp = await receipt("412345678901", dark).resize({ width: 1600, height: 1600, fit: "inside" }).jpeg({ quality: 70 }).toBuffer();
    expect(looksSame(first, await look(await phone(sharp(whatsapp), 88)))).toBe(true);
  });
  it("another payment's receipt is another picture", async () => {
    const first = await look(await phone(receipt("412345678901")));
    expect(looksSame(first, await look(await phone(receipt("498310672215"))))).toBe(false);
  });
  it("keeps the same picture when stored, small, and never fails on rubbish", async () => {
    const l = await look(await phone(receipt("412345678901")));
    const kept = packLook(l);
    expect(kept.length).toBeLessThan(8000);
    expect(looksSame(l, unpackLook(kept))).toBe(true);
    expect(looksSame(l, unpackLook("\\xdeadbeef"))).toBe(false);
  });
});
