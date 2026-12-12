import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { friendly } from "@/lib/actions/result";
import { APP } from "@/config/app";
import { buildStatementPdf, type StatementData } from "@/lib/statement-pdf";
import { statementFonts } from "@/lib/statement-fonts";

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
  // The short IDs printed under the title (owner, 9 Dec 2026).
  const { data: ids } = await supabase.from("matches").select("short_id, teams(short_id)").eq("id", matchId).maybeSingle();
  const row = ids as { short_id?: string; teams?: { short_id?: string } | { short_id?: string }[] | null } | null;
  d.match_short_id = row?.short_id ?? null;
  d.team_short_id = (Array.isArray(row?.teams) ? row?.teams[0]?.short_id : row?.teams?.short_id) ?? null;
  const pdf = await buildStatementPdf(d, `${APP.url}/check/${d.token}`, await statementFonts());
  // File name with the match (owner, 12 Dec 2026): CricSplit-CS-2026-00042-Sky-Hawks-vs-Wipro-2026-11-09.pdf
  const match = d.opponent ? `${d.team_name} vs ${d.opponent}` : d.team_name;
  const name = `CricSplit-${d.ref}-${match}-${d.match_date}`.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/-$/, "") + ".pdf";
  return { pdf, name };
}
