import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { noticeContent, sendAccountNotices, type Notice } from "./account-notice";
import { DECLINE_REASONS, HEARD, TEAM_REQUEST_LIMITS, playersLimitText, teamRequestDetail } from "@shared/team-requests";

const sql = readFileSync("supabase/migrations/20261220180000_team_start_requests.sql", "utf8");
const limitSql = readFileSync("supabase/migrations/20261220200000_team_limit_setting.sql", "utf8");
const base = { id: 1, player_id: "p1", created_at: "2026-12-20T12:00:00Z", first_name: "Rahul", phones: ["919812345678"], emails: ["r@example.com"] };
const wa = { accessToken: "t", phoneNumberId: "123", template: "x", language: "en", apiVersion: "v23.0" };
const em = { apiKey: "re_test", from: "CricSplit <noreply@cricsplit.com>" };

async function send(n: Notice, whatsapp: typeof wa | null = null) {
  const logs: Record<string, unknown>[] = [];
  const db = { rpc: vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === "claim_account_notices") return { data: [n], error: null };
    logs.push(args);
    return { data: null, error: null };
  }) } as unknown as SupabaseClient;
  const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
  // The account-change template is off here: team requests don't depend on it.
  await sendAccountNotices(db, { whatsapp, teamRequestWhatsapp: wa, email: em, fetchImpl: fetchImpl as unknown as typeof fetch });
  return { logs, bodies: fetchImpl.mock.calls.map((c) => JSON.parse(String(((c as unknown[])[1] as RequestInit).body))) };
}

describe("team requests", () => {
  it("the words and limits match the database's", () => {
    for (const d of DECLINE_REASONS) {
      expect(sql).toContain(`when '${d.value}' then '${d.text.replaceAll("'", "''")}'`);
      expect(d.text.length + 1 + TEAM_REQUEST_LIMITS.note).toBeLessThanOrEqual(200);
    }
    expect(sql).toContain(`p_heard not in (${HEARD.map((h) => `'${h.value}'`).join(", ")})`);
  });

  it("says the limit with the same words as the database", () => {
    expect(limitSql).toContain(`'${playersLimitText(0).replace("0", "%")}', v_max`);
  });

  it("splits the message's detail", () => {
    expect(teamRequestDetail("Sky Hawks\nToo few details.")).toEqual({ team: "Sky Hawks", reason: "Too few details." });
    expect(teamRequestDetail("Sky Hawks")).toEqual({ team: "Sky Hawks", reason: "Not given" });
  });

  it("uses Meta's approved template names, with the right values and no button value", async () => {
    const approved = await send({ ...base, kind: "team_request_approved", detail: "Sky Hawks" });
    expect(approved.bodies[0].template).toMatchObject({
      name: "cricsplit_team_request_approved",
      components: [{ type: "body", parameters: [{ type: "text", text: "Rahul" }, { type: "text", text: "Sky Hawks" }] }],
    });
    expect(approved.bodies[0].template.components).toHaveLength(1);
    expect(approved.bodies[1].subject).toBe("You can start Sky Hawks on CricSplit");
    expect(approved.logs.map((l) => `${l.p_channel}:${l.p_status}`)).toEqual(["whatsapp:sent", "email:sent"]);

    const wait = await send({ ...base, kind: "team_request_waitlisted", detail: "Sky Hawks" });
    expect(wait.bodies[0].template.name).toBe("cricsplit_team_request_waitlisted");

    const declined = await send({ ...base, kind: "team_request_declined", detail: `Sky Hawks\n${DECLINE_REASONS[0].text}` });
    expect(declined.bodies[0].template.name).toBe("cricsplit_team_join_request_declined");
    expect(declined.bodies[0].template.components[0].parameters.map((p: { text: string }) => p.text)).toEqual(["Rahul", "Sky Hawks", DECLINE_REASONS[0].text]);
    expect(declined.bodies[1].text).toContain(`The reason: ${DECLINE_REASONS[0].text}`);
  });

  it("the email says where to start the team", () => {
    expect(noticeContent({ ...base, kind: "team_request_approved", detail: "Sky Hawks" }).text).toContain("https://cricsplit.com/teams/new");
  });
});
