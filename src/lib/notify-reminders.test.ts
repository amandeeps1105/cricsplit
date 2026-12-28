import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runReminders } from "./notify";

/** The daily reminders with a pretend WhatsApp and database: nothing is really sent. */
const due = Array.from({ length: 12 }, (_, i) => ({
  player_id: `p${i}`, team_id: "t", match_id: "m", stage: 1, amount_paise: 10000, phone: `9198765432${10 + i}`, first_name: "Rahul", team_name: "Sky Hawks",
}));
function database() {
  const logged: { p_player: string; p_status: string }[] = [];
  const rpc = vi.fn(async (name: string, args: { p_player: string; p_status: string }) => {
    if (name === "cron_due_reminders") return { data: due, error: null };
    if (name === "log_message") logged.push(args);
    return { data: null, error: null };
  });
  return { supabase: { rpc } as unknown as SupabaseClient, logged };
}

describe("runReminders", () => {
  beforeEach(() => {
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "made-up");
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "1");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("everyone is sent one", async () => {
    const send = vi.fn(async () => Response.json({ messages: [{ id: "x" }] }));
    vi.stubGlobal("fetch", send);
    const { supabase, logged } = database();
    expect(await runReminders(supabase, "key")).toEqual({ sent: 12, failed: 0, skipped: 0, waiting: 0 });
    expect(send).toHaveBeenCalledTimes(12);
    expect(new Set(logged.map((l) => l.p_player)).size).toBe(12);
  });

  it.each([
    ["too slow", async () => { throw new DOMException("late", "TimeoutError"); }],
    ["unreachable", async () => { throw new TypeError("fetch failed"); }],
    ["broken on their side", async () => new Response("{}", { status: 503 })],
  ])("WhatsApp %s: stops early; those not tried aren't logged, so they stay due", async (_, answer) => {
    vi.stubGlobal("fetch", vi.fn(answer));
    const { supabase, logged } = database();
    const c = await runReminders(supabase, "key");
    expect(c.sent).toBe(0);
    expect(c.failed).toBeLessThanOrEqual(7);
    expect(c.failed + c.waiting).toBe(12);
    expect(logged.length).toBe(c.failed);
  });

  it("numbers WhatsApp refuses don't stop the run", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { code: 131026, message: "Undeliverable" } }, { status: 400 })));
    const { supabase } = database();
    expect(await runReminders(supabase, "key")).toEqual({ sent: 0, failed: 12, skipped: 0, waiting: 0 });
  });
});
