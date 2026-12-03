import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { noticeContent, noticeTime, sendAccountNotices, type Notice } from "./account-notice";

const notice: Notice = {
  id: 7, player_id: "p1", kind: "upi_changed", created_at: "2026-11-23T03:45:00Z",
  first_name: "Vikram", phones: ["919812345678"], emails: ["vikram@example.com"],
};

/** A fake database: hands out the given notices and records the logs. */
function fakeDb(notices: Notice[]) {
  const logs: Record<string, unknown>[] = [];
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === "claim_account_notices") return { data: notices, error: null };
    if (name === "log_account_notice") logs.push(args);
    return { data: null, error: null };
  });
  return { db: { rpc } as unknown as SupabaseClient, logs, rpc };
}

const wa = { accessToken: "t", phoneNumberId: "123", template: "x", language: "en", apiVersion: "v23.0" };
const em = { apiKey: "re_test", from: "CricSplit <hello@cricsplit.com>" };

describe("account change notices", () => {
  it("a number change goes to the old and the new number, and the email", async () => {
    const { db, logs } = fakeDb([{ ...notice, kind: "phone_changed", phones: ["919800000001", "919800000002"] }]);
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendAccountNotices(db, { whatsapp: wa, email: em, fetchImpl: fetchImpl as unknown as typeof fetch });
    const sentTo = fetchImpl.mock.calls.map((c) => JSON.parse(String(((c as unknown[])[1] as RequestInit).body)).to);
    expect(sentTo).toEqual(["919800000001", "919800000002", ["vikram@example.com"]]);
    expect(logs.map((l) => `${l.p_channel}:${l.p_status}`)).toEqual(["whatsapp:sent", "whatsapp:sent", "email:sent"]);
    expect(noticeContent({ ...notice, kind: "phone_changed" }).whatsapp[1]).toBe("login number");
  });

  it("keeps WhatsApp's message id so the delivered/read ticks can find it", async () => {
    const { db, logs } = fakeDb([notice]);
    const fetchImpl = vi.fn(async (url: string) => new Response(
      url.includes("graph.facebook.com") ? JSON.stringify({ messages: [{ id: "wamid.XYZ" }] }) : "{}", { status: 200 }));
    await sendAccountNotices(db, { whatsapp: wa, email: em, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(logs.map((l) => `${l.p_channel}:${l.p_meta_id ?? "-"}`)).toEqual(["whatsapp:wamid.XYZ", "email:-"]);
    expect(noticeContent({ ...notice, kind: "email_added" }).subject).toBe("Your CricSplit email was added");
  });

  it("a new login goes by email only and names the device", async () => {
    const { db, logs } = fakeDb([{ ...notice, kind: "new_login", phones: ["919800000001"], detail: "Chrome on Android" }]);
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendAccountNotices(db, { whatsapp: wa, email: em, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(((fetchImpl.mock.calls[0] as unknown[])[1] as RequestInit).body));
    expect(body.subject).toBe("New login to your CricSplit account");
    expect(body.text).toContain("Chrome on Android");
    expect(body.text).toContain("Log out everywhere");
    expect(logs.map((l) => `${l.p_channel}:${l.p_status}`)).toEqual(["email:sent"]);
  });

  it("warnings, holds and bans go by email only, with the reason, the end date and how to appeal", async () => {
    const hold = { ...notice, kind: "hold" as const, phones: ["919800000001"], detail: "Fake payment references", created_at: "2026-11-26T18:00:00Z" };
    const { db, logs } = fakeDb([hold, { ...hold, id: 8, kind: "ban" as const }]);
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendAccountNotices(db, { whatsapp: wa, email: em, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(logs.map((l) => `${l.p_channel}:${l.p_status}`)).toEqual(["email:sent", "email:sent"]);
    const h = noticeContent(hold);
    expect(h.subject).toBe("Your CricSplit account is on hold");
    expect(h.text).toContain("on hold until 10 Dec 2026");
    expect(h.text).toContain("The reason: Fake payment references");
    expect(h.text).toContain("pay what you owe");
    expect(h.text).toContain("hello@cricsplit.com");
    const b = noticeContent({ ...hold, kind: "ban" });
    expect(b.text).toContain("still stands");
    expect(noticeContent({ ...hold, kind: "warning" }).text).toContain("12 months");
    expect(noticeContent({ ...hold, kind: "ban_lifted", detail: "Appeal accepted" }).text).toContain("Note from CricSplit: Appeal accepted");
  });

  it("says what changed and when, in India time, and where to get help", () => {
    expect(noticeTime(notice.created_at)).toMatch(/23 Nov 2026, 9:15\s?am/i);
    const c = noticeContent(notice);
    expect(c.whatsapp).toEqual(["Vikram", "UPI ID", noticeTime(notice.created_at)]);
    expect(c.subject).toBe("Your CricSplit UPI ID was changed");
    expect(c.text).toContain("hello@cricsplit.com");
    expect(noticeContent({ ...notice, kind: "upi_removed", first_name: null }).subject).toBe("Your CricSplit UPI ID was removed");
    expect(noticeContent({ ...notice, first_name: "  " }).whatsapp[0]).toBe("there");
  });

  it("sends by WhatsApp and email, and logs each", async () => {
    const { db, logs } = fakeDb([notice]);
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const counts = await sendAccountNotices(db, { whatsapp: wa, email: em, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(counts).toEqual({ sent: 2, failed: 0, skipped: 0 });
    const urls = fetchImpl.mock.calls.map((c) => String((c as unknown[])[0]));
    expect(urls[0]).toContain("graph.facebook.com/v23.0/123/messages");
    expect(urls[1]).toBe("https://api.resend.com/emails");
    const waBody = JSON.parse(String(((fetchImpl.mock.calls[0] as unknown[])[1] as RequestInit).body));
    expect(waBody.template.name).toBe("cricsplit_account_changed");
    const emBody = JSON.parse(String(((fetchImpl.mock.calls[1] as unknown[])[1] as RequestInit).body));
    expect(emBody).toMatchObject({ to: ["vikram@example.com"], subject: "Your CricSplit UPI ID was changed" });
    expect(logs).toEqual([
      { p_notice: 7, p_channel: "whatsapp", p_status: "sent", p_detail: null, p_key: null },
      { p_notice: 7, p_channel: "email", p_status: "sent", p_detail: null, p_key: null },
    ]);
  });

  it("skips what isn't set up, test numbers and missing emails, without sending anything", async () => {
    const { db, logs } = fakeDb([{ ...notice, emails: [] }]);
    const fetchImpl = vi.fn();
    const counts = await sendAccountNotices(db, { whatsapp: null, email: em, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(counts).toEqual({ sent: 0, failed: 0, skipped: 2 });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(logs.map((l) => l.p_detail)).toEqual(["WhatsApp notice template isn't on yet", "No confirmed email"]);

    const beta = fakeDb([notice]);
    await sendAccountNotices(beta.db, { whatsapp: wa, email: null, skipNumber: () => true, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(beta.logs.map((l) => l.p_detail)).toEqual(["Beta test number", "Email isn't set up here"]);
  });

  it("logs a failure on one channel and still tries the other; the daily run passes its key", async () => {
    const { db, logs } = fakeDb([notice]);
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 132001, message: "Template does not exist" } }), { status: 404 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    const counts = await sendAccountNotices(db, { whatsapp: wa, email: em, fetchImpl: fetchImpl as unknown as typeof fetch }, "cron-key");
    expect(counts).toEqual({ sent: 1, failed: 1, skipped: 0 });
    expect(logs[0]).toMatchObject({ p_channel: "whatsapp", p_status: "failed", p_key: "cron-key" });
    expect(String(logs[0].p_detail)).toContain("132001");
    expect(logs[1]).toMatchObject({ p_channel: "email", p_status: "sent", p_key: "cron-key" });
  });
});
