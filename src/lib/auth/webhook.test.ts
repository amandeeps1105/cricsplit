import { describe, expect, it, vi } from "vitest";
import { signWebhook, verifyWebhook, WebhookVerificationError } from "./webhook";
import { maskPhone, otpTemplateMessage, sendOtpViaWhatsApp } from "../whatsapp";

const secret = "v1,whsec_" + Buffer.from("a-test-secret-of-decent-length!!").toString("base64");
const body = JSON.stringify({ user: { phone: "919876543210" }, sms: { otp: "123456" } });
const now = 1_800_000_000;

describe("verifyWebhook", () => {
  it("accepts a correctly signed request", () => {
    const signature = signWebhook(body, "msg_1", now, secret);
    expect(() => verifyWebhook(body, { id: "msg_1", timestamp: String(now), signature }, secret, now)).not.toThrow();
  });

  it("accepts when one of several signatures matches (secret rotation)", () => {
    const signature = "v1,AAAA " + signWebhook(body, "msg_1", now, secret);
    expect(() => verifyWebhook(body, { id: "msg_1", timestamp: String(now), signature }, secret, now)).not.toThrow();
  });

  it("rejects a tampered body", () => {
    const signature = signWebhook(body, "msg_1", now, secret);
    const tampered = body.replace("123456", "000000");
    expect(() => verifyWebhook(tampered, { id: "msg_1", timestamp: String(now), signature }, secret, now)).toThrow(
      WebhookVerificationError,
    );
  });

  it("rejects the wrong secret", () => {
    const other = "v1,whsec_" + Buffer.from("another-secret-entirely-1234567").toString("base64");
    const signature = signWebhook(body, "msg_1", now, other);
    expect(() => verifyWebhook(body, { id: "msg_1", timestamp: String(now), signature }, secret, now)).toThrow(
      WebhookVerificationError,
    );
  });

  it("rejects old or future timestamps (replays)", () => {
    const old = now - 10 * 60;
    const signature = signWebhook(body, "msg_1", old, secret);
    expect(() => verifyWebhook(body, { id: "msg_1", timestamp: String(old), signature }, secret, now)).toThrow(
      /window/,
    );
  });

  it("rejects missing headers", () => {
    expect(() => verifyWebhook(body, { id: null, timestamp: String(now), signature: "v1,x" }, secret, now)).toThrow(
      /Missing/,
    );
  });
});

describe("WhatsApp OTP", () => {
  it("builds an authentication template with the copy-code button", () => {
    const msg = otpTemplateMessage("919876543210", "123456", "cricsplit_login", "en");
    expect(msg.template.name).toBe("cricsplit_login");
    expect(msg.template.components[0]).toEqual({ type: "body", parameters: [{ type: "text", text: "123456" }] });
    expect(msg.template.components[1]).toMatchObject({ type: "button", sub_type: "url", index: "0" });
  });

  it("calls the Cloud API with the token and without a '+' in the number", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await sendOtpViaWhatsApp("+919876543210", "123456", {
      accessToken: "TOKEN",
      phoneNumberId: "PNID",
      template: "cricsplit_login",
      language: "en",
      apiVersion: "v23.0",
    }, fetchMock);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v23.0/PNID/messages");
    expect(init.headers.Authorization).toBe("Bearer TOKEN");
    expect(JSON.parse(init.body).to).toBe("919876543210");
  });

  it("reports Meta's error without leaking the code", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 131030, message: "Recipient not in allowed list" } }), { status: 400 }),
    );
    const config = { accessToken: "T", phoneNumberId: "P", template: "t", language: "en", apiVersion: "v23.0" };
    const error = (await sendOtpViaWhatsApp("919876543210", "654321", config, fetchMock).catch((e) => e)) as Error;
    expect(error.message).toContain("131030");
    expect(error.message).not.toContain("654321");
  });

  it("masks phone numbers for logs", () => {
    expect(maskPhone("919876543210")).toBe("91******3210");
  });
});

describe("friendlyWhatsAppError", () => {
  it("explains test mode and falls back to a generic message", async () => {
    const { friendlyWhatsAppError } = await import("../whatsapp");
    expect(friendlyWhatsAppError(131030)).toMatch(/test mode/);
    expect(friendlyWhatsAppError(undefined)).toMatch(/couldn't send your code/);
  });
});
