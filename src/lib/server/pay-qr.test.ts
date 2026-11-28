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
  it("refuses a changed amount, another key, an expired token and junk", () => {
    const t = payQrToken(d, now, KEY)!;
    const [body, sig] = t.split(".");
    const json = JSON.parse(Buffer.from(body, "base64url").toString());
    const forged = Buffer.from(JSON.stringify({ ...json, a: 1 })).toString("base64url");
    expect(readPayQrToken(`${forged}.${sig}`, now, KEY)).toBeNull();
    expect(readPayQrToken(t, now, "another-key")).toBeNull();
    expect(readPayQrToken(t, now + 8 * 24 * 3600 * 1000, KEY)).toBeNull();
    expect(readPayQrToken("nonsense", now, KEY)).toBeNull();
    expect(readPayQrToken(`${t}.extra`, now, KEY)).toBeNull();
  });
  it("makes nothing without the server key", () => {
    expect(payQrToken(d, now, "")).toBeNull();
    expect(payQrUrl("https://cricsplit.com", d, now, "")).toBeNull();
  });
  it("gives a public .png address", () => {
    expect(payQrUrl("https://cricsplit.com/", d, now, KEY)).toMatch(/^https:\/\/cricsplit\.com\/api\/qr\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.png$/);
  });
  it("draws a PNG", async () => {
    const png = await payQrPng(d);
    expect(png.subarray(1, 4).toString()).toBe("PNG");
  });
});
