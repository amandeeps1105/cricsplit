import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { matchStatement } from "@/lib/server/statement";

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
  const result = await matchStatement(await createClient(), match);
  if ("error" in result) {
    // The Download button (12 Dec 2026) asks with fetch and shows the error itself.
    if (request.headers.get("x-cricsplit-fetch") === "1") return NextResponse.json({ error: result.error }, { status: 400 });
    const back = new URL(`/matches/${match}`, request.url);
    back.searchParams.set("pdf", result.error);
    return NextResponse.redirect(back, 303);
  }
  return new NextResponse(Buffer.from(result.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${result.name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
