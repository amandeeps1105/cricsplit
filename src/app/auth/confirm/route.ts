import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/redirect";
import { notifyAccountChanges } from "@/lib/notify";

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
  // Was this browser already logged in? A link tapped in a mail app's browser shouldn't leave a
  // new login behind there: confirming an email is not a way to log in.
  const { data: before } = await supabase.auth.getUser();

  let result: "confirmed" | "half" | "expired" | "failed" = "failed";
  // Supabase's own link style reports back in the address itself.
  const message = url.searchParams.get("message") ?? "";
  const errorCode = url.searchParams.get("error_code");
  if (tokenHash && type && TYPES.includes(type)) {
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    // Changing an email that's already confirmed (e.g. a Google login) takes two links: one sent to
    // the current address and one to the new one. After the first, Supabase accepts it but
    // changes nothing yet and starts no session, so say there's one more to tap.
    if (!error) result = type === "email_change" && !data.session ? "half" : "confirmed";
    else if (error.code === "otp_expired" || error.status === 403) result = "expired";
  } else if (/confirmation link accepted/i.test(message)) {
    result = "half";
  } else if (errorCode) {
    result = errorCode === "otp_expired" ? "expired" : "failed";
  } else if (code) {
    // Supabase's default email link. Supabase only sends a code back after it has confirmed the
    // email, so it counts as confirmed even when this browser can't use the code to log in
    // (the code only logs in the browser that asked for it; links are usually tapped elsewhere).
    await supabase.auth.exchangeCodeForSession(code).catch(() => null);
    result = "confirmed";
  }
  // An email added or changed: tell the number and the old and new email now (G4). The
  // tapper is often not logged in here, so the server's key sends what's waiting.
  if ((type === "email_change" || code) && result === "confirmed" && process.env.CRON_SECRET) {
    await notifyAccountChanges(supabase, process.env.CRON_SECRET);
  }
  if (!before.user && result === "confirmed") await supabase.auth.signOut({ scope: "local" });
  // Email changes thank the person on a page anyone can open (most links are tapped outside the
  // app, where nobody is logged in). Other links keep going back where they came from.
  if (type === "email_change" || code || message || errorCode) {
    const thanks = new URL("/email-confirmed", url.origin);
    thanks.searchParams.set("status", result);
    return NextResponse.redirect(thanks);
  }
  const target = new URL(next, url.origin);
  target.searchParams.set("email", result);
  return NextResponse.redirect(target);
}
