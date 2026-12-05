import { describe, expect, it, vi } from "vitest";
import { EmailSendError, sendEmail } from "./email";

const config = { apiKey: "k", from: "CricSplit <noreply@cricsplit.com>" };

describe("sendEmail time limit (5 Dec 2026)", () => {
  it("gives the send a time limit", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await sendEmail("a@b.co", "Hi", "Text", config, fetchMock);
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
  it("turns a timeout into an ordinary failed send", async () => {
    const fetchMock = vi.fn().mockRejectedValue(Object.assign(new Error("timeout"), { name: "TimeoutError" }));
    const e = await sendEmail("a@b.co", "Hi", "Text", config, fetchMock).catch((x) => x);
    expect(e).toBeInstanceOf(EmailSendError);
    expect(e.message).toBe("The email service didn't answer within 10 seconds");
  });
});
