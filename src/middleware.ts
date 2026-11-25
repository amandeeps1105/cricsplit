import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { PHONE_OTP_LIVE, SESSION_COOKIE_OPTIONS } from "@/lib/supabase/env";

/** Pages anyone can open without signing in. */
const PUBLIC_PATHS = ["/", "/login", "/privacy", "/terms", "/licences", "/help", "/auth/callback", "/auth/confirm", "/auth/ended", "/email-confirmed", "/account/confirm-change", "/bot-check"];
/** Pages a signed-in Google user can open before verifying a mobile number. */
const BEFORE_PHONE = ["/verify-phone", "/privacy", "/terms", "/licences", "/help", "/auth/callback", "/auth/confirm", "/auth/ended", "/email-confirmed", "/account/confirm-change"];

export async function middleware(request: NextRequest) {
  // One address for the app: www.cricsplit.com -> cricsplit.com. Logins are
  // saved per address, so mixing the two looks like being logged out.
  const host = request.headers.get("host") ?? "";
  if (host.startsWith("www.")) {
    const apex = request.nextUrl.clone();
    apex.host = host.slice(4);
    return NextResponse.redirect(apex, 308);
  }

  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });

  // Refreshes the session if needed and checks it. getClaims verifies the
  // login token locally when the project uses signing keys (no round trip to
  // the auth server on every tap), and falls back to asking the server.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const user = claims?.sub ? { id: claims.sub, phone: String(claims.phone ?? "") } : null;

  // A redirect must carry any refreshed login cookies, or the browser keeps
  // the old (now used-up) refresh token and the player gets logged out.
  const redirectTo = (target: URL) => {
    const r = NextResponse.redirect(target);
    for (const c of response.cookies.getAll()) r.cookies.set(c);
    return r;
  };

  const path = request.nextUrl.pathname;
  // The match PDF's QR code opens /check/<code> for anyone (a summary only).
  const isPublic = PUBLIC_PATHS.includes(path) || path.startsWith("/check/");

  if (!user && !isPublic) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = "";
    login.searchParams.set("next", path);
    return redirectTo(login);
  }
  // Signed-in people skip the landing and login pages.
  if (user && (path === "/login" || path === "/")) {
    const home = request.nextUrl.clone();
    home.pathname = "/dashboard";
    home.search = "";
    return redirectTo(home);
  }
  // Signed in with Google but no verified mobile number yet: verify it first,
  // so the same person can't end up with two accounts.
  if (user && PHONE_OTP_LIVE && !user.phone && !BEFORE_PHONE.includes(path) && !path.startsWith("/check/")) {
    const verify = request.nextUrl.clone();
    verify.pathname = "/verify-phone";
    verify.search = "";
    if (path !== "/dashboard") verify.searchParams.set("next", path);
    return redirectTo(verify);
  }
  return response;
}

export const config = {
  // Everything except static files, images, the Supabase auth hook endpoint, the cron runs and the
  // mobile app's API (/api/v1 checks its own "Authorization: Bearer" login; cookies play no part).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icon|apple-icon|api/auth/send-sms|api/cron|api/v1|monitoring|robots.txt|sw.js|offline.html|start.html|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$).*)",
  ],
};
