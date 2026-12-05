import { describe, expect, it, vi } from "vitest";
import { messageText, rupeesText, sendOtpViaWhatsApp, sendTemplate, templateMessage, TEMPLATES, WhatsAppSendError } from "./whatsapp";

const config = { accessToken: "t", phoneNumberId: "123", template: "cricsplit_login", language: "en", apiVersion: "v23.0" };

describe("utility templates", () => {
  it("puts the body values in order, with the link ending for the Pay button", () => {
    expect(templateMessage("919876543210", TEMPLATES.dues_reminder, "en", ["Rahul", "Sky Hawks", "409"], "teams/abc/pay")).toEqual({
      messaging_product: "whatsapp", to: "919876543210", type: "template",
      template: {
        name: "cricsplit_dues_reminder", language: { code: "en" },
        components: [
          { type: "body", parameters: [{ type: "text", text: "Rahul" }, { type: "text", text: "Sky Hawks" }, { type: "text", text: "409" }] },
          { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: "teams/abc/pay" }] },
        ],
      },
    });
  });
  it("has no button part for static-link templates", () => {
    const m = templateMessage("91", TEMPLATES.team_invite, "en", ["A", "B", "C"]);
    expect(m.template.components).toHaveLength(1);
  });
  it("writes amounts the Indian way", () => {
    expect(rupeesText(110500)).toBe("1,105");
    expect(rupeesText(40950)).toBe("409.50");
    expect(rupeesText(12345600)).toBe("1,23,456");
  });
  it("sends to Meta, and refuses bad numbers and empty values", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await sendTemplate("+91 98765 43210", "payment_approved", ["Rahul", "Aman", "409", "Sky Hawks", "0"], config, undefined, fetchMock);
    expect(fetchMock).toHaveBeenCalledWith("https://graph.facebook.com/v23.0/123/messages", expect.objectContaining({ method: "POST" }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).to).toBe("919876543210");
    await expect(sendTemplate("12", "team_invite", ["A", "B", "C"], config, undefined, fetchMock)).rejects.toThrow(/Invalid phone/);
    await expect(sendTemplate("919876543210", "team_invite", ["A", "", "C"], config, undefined, fetchMock)).rejects.toThrow(/Empty/);
  });
});

describe("messageText", () => {
  it("removes line breaks, tabs, hidden characters and long space runs that WhatsApp refuses", () => {
    expect(messageText("Sky\nHawks\t  XI\u200B")).toBe("Sky Hawks XI");
    expect(messageText("     ")).toBe("-");
  });
  it("cuts very long values short", () => {
    expect(messageText("a".repeat(300)).length).toBe(250);
  });
});

describe("match finalized QR message (paying by QR)", () => {
  it("puts the QR image in the header, then the body and the I've paid button", () => {
    const m = templateMessage("919876543210", TEMPLATES.match_due, "en", ["Rahul", "Sky Hawks v Delhi on 28 Nov", "273", "273", "Amandeep"],
      "teams/abc/pay", "https://cricsplit.com/api/qr/x.y.png");
    expect(m.template.name).toBe("cricsplit_match_due");
    expect(m.template.components[0]).toEqual({ type: "header", parameters: [{ type: "image", image: { link: "https://cricsplit.com/api/qr/x.y.png" } }] });
    expect((m.template.components[1] as { type: string }).type).toBe("body");
    expect(m.template.components[2]).toEqual({ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: "teams/abc/pay" }] });
  });
  it("refuses an image address that isn't https", async () => {
    const send = sendTemplate("919876543210", "match_due", ["a", "b", "c", "d", "e"], config, "teams/x/pay", vi.fn() as unknown as typeof fetch, "http://x/y.png");
    await expect(send).rejects.toThrow("Invalid image address");
  });
});

describe("time limit (5 Dec 2026)", () => {
  const timedOut = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
  it("gives every send a time limit", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await sendTemplate("919876543210", "team_invite", ["A", "B", "C"], config, undefined, fetchMock);
    await sendOtpViaWhatsApp("919876543210", "123456", config, fetchMock);
    for (const call of fetchMock.mock.calls) expect(call[1].signal).toBeInstanceOf(AbortSignal);
  });
  it("turns a timeout into an ordinary failed send, logged without the number", async () => {
    const fetchMock = vi.fn().mockRejectedValue(timedOut());
    const e = await sendTemplate("919876543210", "team_invite", ["A", "B", "C"], config, undefined, fetchMock).catch((x) => x);
    expect(e).toBeInstanceOf(WhatsAppSendError);
    expect(e.message).toBe("WhatsApp didn't answer within 10 seconds");
    expect(e.status).toBe(504);
    expect(e.message).not.toMatch(/131026/); // never marks the player "Not on WhatsApp"
  });
  it("gives the login code 3.5 seconds, inside Supabase's 5-second limit", async () => {
    const fetchMock = vi.fn().mockRejectedValue(timedOut());
    await expect(sendOtpViaWhatsApp("919876543210", "123456", config, fetchMock)).rejects.toThrow("within 3.5 seconds");
  });
  it("really stops waiting when Meta never answers", async () => {
    // Node's own timer (fake clocks can't drive it), shortened to 50 ms for the test.
    const real = AbortSignal.timeout.bind(AbortSignal);
    const spy = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => real(50));
    try {
      const hang = vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      }));
      const e = await sendTemplate("919876543210", "team_invite", ["A", "B", "C"], config, undefined, hang as unknown as typeof fetch).catch((x) => x);
      expect(e).toBeInstanceOf(WhatsAppSendError);
      expect(spy).toHaveBeenCalledWith(10_000);
    } finally {
      spy.mockRestore();
    }
  });
  it("passes other network errors on unchanged", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expect(sendTemplate("919876543210", "team_invite", ["A", "B", "C"], config, undefined, fetchMock)).rejects.toThrow(TypeError);
  });
});
