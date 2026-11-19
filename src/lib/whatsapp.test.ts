import { describe, expect, it, vi } from "vitest";
import { messageText, rupeesText, sendTemplate, templateMessage, TEMPLATES } from "./whatsapp";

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
