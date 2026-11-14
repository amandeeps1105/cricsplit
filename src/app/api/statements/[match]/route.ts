import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { friendly } from "@/lib/actions/result";
import { APP } from "@/config/app";
import { buildStatementPdf, type StatementData } from "@/lib/statement-pdf";
import { statementFonts } from "@/lib/statement-fonts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The admin downloads a match PDF. A form post from our own pages only; the
 * database checks it's the admin (with a recent code) and that the match is
 * finalized, records the statement and returns its contents.
 */
export async function POST(request: Request, { params }: { params: Promise<{ match: string }> }) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return new NextResponse("Not allowed", { status: 403 });

  const { match } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(match)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_match_statement", { p_match: match });
  if (error || !data) {
    const back = new URL(`/matches/${match}`, request.url);
    back.searchParams.set("pdf", error ? friendly(error) : "Couldn't make the PDF");
    return NextResponse.redirect(back, 303);
  }
  const d = data as StatementData;
  const pdf = await buildStatementPdf(d, `${APP.url}/check/${d.token}`, await statementFonts());
  const name = `CricSplit-${d.ref}-${d.team_name}-${d.match_date}.pdf`.replace(/[^A-Za-z0-9._-]+/g, "-");
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
