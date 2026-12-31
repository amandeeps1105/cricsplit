import "server-only";
import { shortDateTime } from "@/lib/format";
import { formatRupees } from "@/lib/money/split";
import { createClient } from "@/lib/supabase/server";

export type Check =
  | { found: false }
  | { found: true; ref: string; issued_at: string; team_name: string; match_label: string; total_paise: number;
      players: number; collected_paise: number; state: "same" | "changed" | "gone" };

export const VERDICT = {
  same: { head: "Genuine", title: "Genuine CricSplit statement", tone: "good", body: "It matches our records: the match's costs and who shares them haven't changed since it was made." },
  changed: { head: "Changed Since", title: "Genuine, but the match has changed since", tone: "careful", body: "This statement was made by CricSplit, but the match's costs or players have been changed since. Ask the captain for a new one." },
  gone: { head: "Match Deleted", title: "Genuine, but the match no longer exists", tone: "careful", body: "This statement was made by CricSplit, but the match has since been deleted." },
} as const;

/** What the code on a match PDF leads to: a summary only. */
export async function checkStatement(code: string): Promise<Check> {
  const valid = /^[A-Za-z0-9_-]{20,40}$/.test(code);
  const { data } = valid ? await (await createClient()).rpc("check_statement", { p_token: code }) : { data: null };
  return (data ?? { found: false }) as Check;
}

/** The summary's lines. */
export function statementRows(c: Extract<Check, { found: true }>): [label: string, value: string][] {
  return [
    ["Reference", c.ref], ["Team", c.team_name], ["Match", c.match_label], ["Total cost", formatRupees(c.total_paise)],
    ["Players", String(c.players)], ["Collected when made", formatRupees(c.collected_paise)], ["Made on", shortDateTime(c.issued_at)],
  ];
}
