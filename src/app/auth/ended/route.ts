import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { loginCookies } from "@/lib/auth/ended";

/**
 * This browser's login was ended (a newer login, "Log out everywhere else" on another
 * device, a number change, or a ban). Its token can still look valid for up to an hour,
 * so clear it here and go to the login page.
 *
 * Supabase's own sign-out stops early when the login no longer exists, leaving the
 * cookies behind (the login page would then send the browser straight back here, round
 * and round), so the login cookies are always cleared here as well (fixed 27 Nov 2026).
 * A banned account is simply logged out; it's told it's banned if it asks for a code.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  const banned = new URL(request.url).searchParams.get("banned") === "1";
  const response = NextResponse.redirect(new URL(banned ? "/login" : "/login?ended=1", request.url));
  for (const name of loginCookies(request.headers.get("cookie"))) {
    response.cookies.set(name, "", { path: "/", maxAge: 0 });
  }
  return response;
}
