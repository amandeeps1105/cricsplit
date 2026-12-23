import { describe, expect, it } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import { scrubEvent, scrubLog, scrubText, sentryOptions, sentryOrigin } from "./error-reporting";

describe("error reports carry nothing personal", () => {
  it("hides numbers, emails, UPI IDs and UTRs", () => {
    expect(scrubText("Payment 412345678901 from rahul@okaxis, +91 98765 43210 / 9876543210, a@b.com"))
      .toBe("Payment [utr] from [hidden], [number] / [number], [hidden]");
  });
  it("drops the user, cookies, headers and search part", () => {
    const e = scrubEvent({
      type: undefined, user: { id: "x", ip_address: "1.2.3.4" }, message: "rahul@okaxis",
      request: { url: "https://cricsplit.com/admin/players?q=98765", cookies: { a: "b" }, headers: { authorization: "x" }, query_string: "q=98765" },
      breadcrumbs: [{ data: { url: "/x?phone=9876543210" } }],
    } as ErrorEvent);
    expect(e.user).toBeUndefined();
    expect(e.request).toEqual({ url: "https://cricsplit.com/admin/players" });
    expect(e.message).toBe("[hidden]");
    expect(e.breadcrumbs?.[0].data?.url).toBe("/x");
  });
  it("log lines: hides numbers and IDs in the message and details, drops who the person is", () => {
    const log = scrubLog({
      level: "error", message: "failed for 91******3210: +91 98765 43210, a@b.com",
      attributes: { "user.id": "x", "user.email": "a@b.com", "user.name": "Rahul", detail: "rahul@okaxis 412345678901", ms: 12 },
    });
    expect(log.message).toBe("failed for [number]: [number], [hidden]");
    expect(log.attributes).toEqual({ detail: "[hidden] [utr]", ms: 12 });
    expect(sentryOptions.beforeSendLog).toBe(scrubLog);
  });
  it("works out where errors may be sent", () => {
    expect(sentryOrigin("https://abc@o1.ingest.de.sentry.io/2")).toBe("https://o1.ingest.de.sentry.io");
    expect(sentryOrigin("")).toBe("");
  });
});
