import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { deliveryUpdates, failReason, failedDeliveries, metaSignatureOk } from "./whatsapp-webhook";

const sign = (body: string, secret: string) => "sha256=" + createHmac("sha256", secret).update(body).digest("hex");

describe("metaSignatureOk", () => {
  it("accepts Meta's signature and refuses anything else", () => {
    const body = '{"entry":[]}';
    expect(metaSignatureOk(body, sign(body, "s3cret"), "s3cret")).toBe(true);
    expect(metaSignatureOk(body, sign(body, "other"), "s3cret")).toBe(false);
    expect(metaSignatureOk(body + " ", sign(body, "s3cret"), "s3cret")).toBe(false);
    expect(metaSignatureOk(body, null, "s3cret")).toBe(false);
    expect(metaSignatureOk(body, "sha256=abc", "s3cret")).toBe(false);
    expect(metaSignatureOk(body, sign(body, ""), "")).toBe(false);
  });
});

describe("failedDeliveries", () => {
  it("picks out failed messages and their error codes only", () => {
    const body = {
      entry: [{ changes: [{ value: { statuses: [
        { id: "wamid.A", status: "delivered" },
        { id: "wamid.B", status: "failed", errors: [{ code: 131026, title: "Message undeliverable" }] },
        { id: "wamid.C", status: "failed" },
      ] } }] }],
    };
    expect(failedDeliveries(body)).toEqual([{ id: "wamid.B", code: 131026 }, { id: "wamid.C", code: null }]);
  });
  it("ignores anything odd", () => {
    expect(failedDeliveries(null)).toEqual([]);
    expect(failedDeliveries({ entry: "x" })).toEqual([]);
    expect(failedDeliveries({ entry: [{ changes: [{ value: { statuses: [{ id: 5, status: "failed" }] } }] }] })).toEqual([]);
  });
});

describe("deliveryUpdates", () => {
  it("picks out delivered and read reports with Meta's time", () => {
    const body = {
      entry: [{ changes: [{ value: { statuses: [
        { id: "wamid.A", status: "sent", timestamp: "1764750000" },
        { id: "wamid.A", status: "delivered", timestamp: "1764750060" },
        { id: "wamid.B", status: "read", timestamp: "1764750120" },
        { id: "wamid.C", status: "failed" },
        { id: "wamid.D", status: "delivered", timestamp: "nonsense" },
      ] } }] }],
    };
    expect(deliveryUpdates(body)).toEqual([
      { id: "wamid.A", status: "delivered", at: new Date(1764750060 * 1000).toISOString() },
      { id: "wamid.B", status: "read", at: new Date(1764750120 * 1000).toISOString() },
      { id: "wamid.D", status: "delivered", at: null },
    ]);
  });
  it("ignores anything odd", () => {
    expect(deliveryUpdates(null)).toEqual([]);
    expect(deliveryUpdates({ entry: [{ changes: [{ value: { statuses: [{ id: 5, status: "read" }] } }] }] })).toEqual([]);
  });
});

describe("failReason", () => {
  it("puts Meta's codes in plain words and keeps our own send errors", () => {
    expect(failReason("WhatsApp couldn't deliver it (131026)")).toMatch(/can't get WhatsApp/);
    expect(failReason("WhatsApp couldn't deliver it (131049)")).toMatch(/held it back/);
    expect(failReason("WhatsApp couldn't deliver it (999)")).toBe("WhatsApp couldn't deliver it (code 999)");
    expect(failReason("WhatsApp rejected the message (100: Invalid parameter)")).toBe("WhatsApp rejected the message (100: Invalid parameter)");
    expect(failReason(null)).toBeNull();
  });
});
