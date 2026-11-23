import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notReceivedValues, sendNotReceived, type NotReceivedData } from "./not-received";
import { badgeText, safeNotificationLink } from "./notification-link";

const row: NotReceivedData = {
  player_id: "p1", team_id: "t1", phone: "919812345678", first_name: "Rahul", amount_paise: 80000,
  team_name: "Sky Hawks", marked_by: "Amandeep", reason: "Not in my bank statement",
};

/** A fake database: returns the given rows for the message and records the log. */
function fakeDb(rows: NotReceivedData[]) {
  const logs: Record<string, unknown>[] = [];
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === "not_received_message_data") return { data: rows, error: null };
    if (name === "log_message") logs.push(args);
    return { data: null, error: null };
  });
  return { db: { rpc } as unknown as SupabaseClient, logs };
}

const wa = { accessToken: "t", phoneNumberId: "123", template: "x", language: "en", apiVersion: "v23.0" };

describe("payment not received (WhatsApp)", () => {
  it("fills the template as Meta approved it, with the Pay link", async () => {
    const { db, logs } = fakeDb([row]);
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await sendNotReceived(db, "pay1", { whatsapp: wa, fetchImpl: fetchImpl as unknown as typeof fetch })).toBe("sent");
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("graph.facebook.com/v23.0/123/messages");
    const msg = JSON.parse(String(init.body));
    expect(msg.to).toBe("919812345678");
    expect(msg.template.name).toBe("cricsplit_payment_not_received");
    expect(msg.template.components[0].parameters.map((p: { text: string }) => p.text))
      .toEqual(["Rahul", "800", "Sky Hawks", "Amandeep", "Not in my bank statement"]);
    expect(msg.template.components[1]).toMatchObject({ type: "button", sub_type: "url", parameters: [{ text: "teams/t1/pay" }] });
    expect(logs).toEqual([{ p_template: "payment_not_received", p_player: "p1", p_team: "t1", p_amount_paise: 80000,
                            p_status: "sent", p_detail: null }]);
  });

  it("sends nothing for a 'my mistake' reversal (the database returns no row)", async () => {
    const { db, logs } = fakeDb([]);
    const fetchImpl = vi.fn();
    expect(await sendNotReceived(db, "pay1", { whatsapp: wa, fetchImpl: fetchImpl as unknown as typeof fetch })).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(logs).toEqual([]);
  });

  it("skips Beta test numbers and logs a failure without throwing", async () => {
    const skip = fakeDb([row]);
    expect(await sendNotReceived(skip.db, "pay1", { whatsapp: wa, skipNumber: () => true })).toBe("skipped");
    expect(skip.logs[0]).toMatchObject({ p_status: "skipped", p_detail: "Beta test number" });

    const fail = fakeDb([row]);
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ error: { code: 131026, message: "Undeliverable" } }), { status: 400 }));
    expect(await sendNotReceived(fail.db, "pay1", { whatsapp: wa, fetchImpl: fetchImpl as unknown as typeof fetch })).toBe("failed");
    expect(fail.logs[0]).toMatchObject({ p_status: "failed" });
    expect(String(fail.logs[0].p_detail)).toContain("131026");

    const off = fakeDb([row]);
    expect(await sendNotReceived(off.db, "pay1", { whatsapp: null })).toBe("skipped");
  });

  it("never sends an empty value", () => {
    const v = notReceivedValues({ ...row, first_name: " ", marked_by: "", reason: "" });
    expect(v.body).toEqual(["there", "800", "Sky Hawks", "your treasurer", "No reason given"]);
    expect(notReceivedValues({ ...row, amount_paise: 40950 }).body[1]).toBe("409.50");
  });
});

describe("the bell", () => {
  it("caps the count at 9+", () => {
    expect(badgeText(3)).toBe("3");
    expect(badgeText(9)).toBe("9");
    expect(badgeText(10)).toBe("9+");
  });

  it("only opens links inside CricSplit", () => {
    expect(safeNotificationLink("/teams/abc-123/pay")).toBe("/teams/abc-123/pay");
    expect(safeNotificationLink("//evil.example")).toBe("/notifications");
    expect(safeNotificationLink("https://evil.example")).toBe("/notifications");
    expect(safeNotificationLink("/teams?x=1")).toBe("/notifications");
    expect(safeNotificationLink(null)).toBe("/notifications");
  });
});
