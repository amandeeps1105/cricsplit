import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { friendly } from "@/lib/actions/result";
import { APP } from "@/config/app";
import { buildStatementPdf, type StatementData } from "@/lib/statement-pdf";
import { statementFiles } from "@/lib/statement-fonts";
import { statementSplit } from "@/lib/statement-view";
import { getMatchDetail, getRoster } from "@/lib/data";
import { toPayBacks } from "@shared/pay-back";

/**
 * The admin's match PDF. The database checks it's the admin (with a recent code) and that
 * the match is finalized, records the statement and returns its contents. Shared by the
 * website's form post (/api/statements/[match]) and the app (POST /api/v1/admin/statement).
 */
export async function matchStatement(supabase: SupabaseClient, matchId: string): Promise<{ error: string } | { pdf: Uint8Array; name: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(matchId)) return { error: "Match not found." };
  const { data, error } = await supabase.rpc("admin_match_statement", { p_match: matchId });
  if (error || !data) return { error: error ? friendly(error) : "Couldn't make the PDF" };
  const d = data as StatementData;
  // The short IDs (owner, 9 Dec 2026), and page 2's table: read with the admin's own login, so the database's read rules apply.
  const [{ data: ids }, detail, backs] = await Promise.all([
    supabase.from("matches").select("short_id, team_id, teams(short_id, captain_id, treasurer_id)").eq("id", matchId).maybeSingle(),
    getMatchDetail(supabase, matchId),
    supabase.rpc("match_paybacks", { p_match: matchId }),
  ]);
  type Team = { short_id?: string; captain_id: string | null; treasurer_id: string | null };
  const row = ids as { short_id?: string; team_id: string; teams?: Team | Team[] | null } | null;
  const team = (Array.isArray(row?.teams) ? row?.teams[0] : row?.teams) ?? null;
  const roster = row ? await getRoster(supabase, row.team_id) : [];
  const names = new Map(roster.map((r) => [r.player_id, r.full_name]));
  d.match_short_id = row?.short_id ?? null;
  d.team_short_id = team?.short_id ?? null;
  const split = statementSplit({ ...detail, payBacks: toPayBacks(backs.data), name: (id) => names.get(id) ?? "Former player",
    collector: team ? team.treasurer_id ?? team.captain_id : null });
  // Page 2 must add up to page 1. If something didn't load (or the match changed just now), no PDF rather than a wrong one.
  if (!row || roster.length === 0 || backs.error || split.rows.reduce((t, r) => t + r.share, 0) !== Number(d.total_paise)) {
    return { error: "Couldn't load the whole split. Try again in a minute." };
  }
  const pdf = await buildStatementPdf(d, split, `${APP.url}/check/${d.token}`, await statementFiles());
  // File name with the match (owner, 12 Dec 2026): CricSplit-CS-2026-00042-Sky-Hawks-vs-Wipro-2026-11-09.pdf
  const match = d.opponent ? `${d.team_name} vs ${d.opponent}` : d.team_name;
  const name = `CricSplit-${d.ref}-${match}-${d.match_date}`.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/-$/, "") + ".pdf";
  return { pdf, name };
}
