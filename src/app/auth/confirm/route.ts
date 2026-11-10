import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/redirect";

const TYPES: EmailOtpType[] = ["email_change", "email", "signup", "invite", "magiclink", "recovery"];

/**
 * Email confirmation links land here (e.g. after adding an email in Profile).
 * Works on any device: the link carries a one-time token we check with Supabase.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"), "/profile");
  const supabase = await createClient();

  let ok = false;
  if (tokenHash && type && TYPES.includes(type)) {
    ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  } else if (code) {
    // Supabase's default email link (works in the same browser only).
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }
  const target = new URL(next, url.origin);
  target.searchParams.set("email", ok ? "confirmed" : "failed");
  return NextResponse.redirect(target);
}
