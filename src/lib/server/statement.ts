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
  const pdf = await buildStatementPdf(d, `${APP.url}/check/${d.token}`, await statementFonts());
  const name = `CricSplit-${d.ref}-${d.team_name}-${d.match_date}.pdf`.replace(/[^A-Za-z0-9._-]+/g, "-");
  return { pdf, name };
}
