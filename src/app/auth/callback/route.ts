import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/redirect";
import { afterLogin } from "@/lib/server/sessions";

/** Google sign-in returns here; swap the one-time code for a session. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      await afterLogin(supabase).catch(() => {});   // the "new login" email; the daily run sends it otherwise
      return NextResponse.redirect(new URL(next, url.origin));
    }
  }
  // Refused or cancelled (for example while new sign-ups are paused): say so on the login screen.
  return NextResponse.redirect(new URL("/login?failed=google", url.origin));
}
