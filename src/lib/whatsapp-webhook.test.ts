import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { failedDeliveries, metaSignatureOk } from "./whatsapp-webhook";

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
