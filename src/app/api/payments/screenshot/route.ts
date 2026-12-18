import { createClient } from "@/lib/supabase/server";
import { handleProofUpload } from "@/lib/server/payment-proof";

export const dynamic = "force-dynamic";

/**
 * POST /api/payments/screenshot (form: file, team, hash): the website's Pay page uploads a
 * payment screenshot here, as the logged-in player. Only from CricSplit's own pages: a request with
 * no Origin is refused too, like the statements and monitoring routes (code review finding 4,
 * 18 Dec 2026). Browsers send Origin on every POST; the app uses /api/v1/payments/screenshot.
 */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || (origin !== new URL(request.url).origin && origin !== process.env.NEXT_PUBLIC_APP_URL)) {
    return Response.json({ error: "Not allowed" }, { status: 403 });
  }
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return Response.json({ error: "Please log in again." }, { status: 401 });
  return handleProofUpload(supabase, request);
}
