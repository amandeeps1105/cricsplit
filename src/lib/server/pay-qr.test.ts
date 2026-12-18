import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { payQrPng, payQrToken, payQrUrl, readPayQrToken } from "./pay-qr";

const d = { upiId: "amandeep@okhdfc", payeeName: "Amandeep Singh", amountPaise: 27300, note: "CS-7532EF Sky Hawks v Delhi Dominators 28 Nov" };
const KEY = "test-server-key";
const now = Date.UTC(2026, 10, 28, 12);

describe("QR image tokens (paying by QR)", () => {
  it("reads back what it signed", () => {
    const t = payQrToken(d, now, KEY)!;
    expect(readPayQrToken(t, now, KEY)).toEqual(d);
  });
  it("hides the UPI ID, the name and the amount: nothing readable in the link (code review finding 6)", () => {
    const t = payQrToken(d, now, KEY)!;
    expect(t.startsWith("q2.")).toBe(true);
    const url = payQrUrl("https://cricsplit.com", d, now, KEY)!;
    const decoded = Buffer.from(t.split(".")[1], "base64url").toString("latin1");
    for (const text of [url, decoded]) {
      expect(text).not.toContain("amandeep@okhdfc");
      expect(text).not.toContain("okhdfc");
      expect(text).not.toContain("Amandeep");
      expect(text).not.toContain("27300");
    }
    // Two links for the same payment differ (a fresh random start each time).
    expect(payQrToken(d, now, KEY)).not.toBe(t);
  });
  it("refuses a changed token, another key, an expired token and junk", () => {
    const t = payQrToken(d, now, KEY)!;
    const body = Buffer.from(t.split(".")[1], "base64url");
    body[20] ^= 1; // one bit changed in the middle
    expect(readPayQrToken(`q2.${body.toString("base64url")}`, now, KEY)).toBeNull();
    expect(readPayQrToken(t, now, "another-key")).toBeNull();
    expect(readPayQrToken(t, now + 8 * 24 * 3600 * 1000, KEY)).toBeNull();
    expect(readPayQrToken("nonsense", now, KEY)).toBeNull();
    expect(readPayQrToken(`${t}.extra`, now, KEY)).toBeNull();
  });
  it("still reads an old signed link until it expires, and refuses a forged old one", () => {
    // The format used until 18 Dec 2026 ("<details>.<signature>", readable but signed).
    const signKey = createHmac("sha256", KEY).update("cricsplit:pay-qr:v1").digest();
    const body = Buffer.from(JSON.stringify({ u: d.upiId, n: d.payeeName, a: d.amountPaise, t: d.note, e: now + 7 * 24 * 3600 * 1000 })).toString("base64url");
    const old = `${body}.${createHmac("sha256", signKey).update(body).digest("base64url")}`;
    expect(readPayQrToken(old, now, KEY)).toEqual(d);
    expect(readPayQrToken(old, now + 8 * 24 * 3600 * 1000, KEY)).toBeNull();
    const forged = Buffer.from(JSON.stringify({ u: "thief@ybl", n: "X", a: 1, t: "x", e: now + 1000 })).toString("base64url");
    expect(readPayQrToken(`${forged}.${old.split(".")[1]}`, now, KEY)).toBeNull();
  });
  it("makes nothing without the server key", () => {
    expect(payQrToken(d, now, "")).toBeNull();
    expect(payQrUrl("https://cricsplit.com", d, now, "")).toBeNull();
  });
  it("gives a public .png address", () => {
    expect(payQrUrl("https://cricsplit.com/", d, now, KEY)).toMatch(/^https:\/\/cricsplit\.com\/api\/qr\/q2\.[A-Za-z0-9_-]+\.png$/);
  });
  it("draws a PNG", async () => {
    const png = await payQrPng(d);
    expect(png.subarray(1, 4).toString()).toBe("PNG");
  });
});
