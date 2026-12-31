import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { PHONE_OTP_LIVE, SESSION_COOKIE_OPTIONS } from "@/lib/supabase/env";
import { loginEnded, WAS_LOGGED_IN } from "@/lib/auth/ended";
import { WAIT_MS, within } from "@/lib/wait-limits";
import { websitePath } from "@/lib/website";

/** Pages anyone can open without signing in. */
const PUBLIC_PATHS = ["/", "/login", "/privacy", "/terms", "/licences", "/help", "/auth/callback", "/auth/confirm", "/auth/ended", "/email-confirmed", "/account/confirm-change", "/bot-check"];
/** Pages a login waiting for its email code (number unused for 6 months) can open. */
const BEFORE_EMAIL_CODE = ["/email-check", "/privacy", "/terms", "/licences", "/help", "/auth/ended", "/auth/confirm", "/email-confirmed"];
/** This browser's login was checked recently (its id); checked again after this many seconds. */
const SESSION_COOKIE = "cs-sid";
const SESSION_RECHECK_SECONDS = 300;
/** "Last seen" (section Q): written at most once an hour; this cookie skips the call meanwhile. */
const SEEN_COOKIE = "cs-seen";
const SEEN_EVERY_SECONDS = 60 * 60;
/** Pages a signed-in Google user can open before verifying a mobile number. */
const BEFORE_PHONE = ["/verify-phone", "/privacy", "/terms", "/licences", "/help", "/auth/callback", "/auth/confirm", "/auth/ended", "/email-confirmed", "/account/confirm-change"];

/** A Supabase login cookie (sb-<project>-auth-token, maybe split into .0/.1) or "was logged in here". */
function hasLoginCookie(request: NextRequest) {
  return request.cookies.getAll().some(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name) || name === WAS_LOGGED_IN);
}

/** Logged out on a computer or tablet: the website's look of the page, at the same address (src/lib/website.ts). */
function website(request: NextRequest) {
  const to = websitePath(request.nextUrl.pathname, request.headers.get("user-agent"));
  if (!to) return null;
  const url = request.nextUrl.clone();
  url.pathname = to;
  return NextResponse.rewrite(url, { request });
}

export async function middleware(request: NextRequest, event?: NextFetchEvent) {
  // One address for the app: www.cricsplit.com -> cricsplit.com. Logins are
  // saved per address, so mixing the two looks like being logged out.
  const host = request.headers.get("host") ?? "";
  if (host.startsWith("www.")) {
    const apex = request.nextUrl.clone();
    apex.host = host.slice(4);
    return NextResponse.redirect(apex, 308);
  }

  const path = request.nextUrl.pathname;
  // The match PDF's QR code opens /check/<code> for anyone (a summary only), and a team's join
  // link opens /join/<code> (the team's name and logo only).
  const isPublic = PUBLIC_PATHS.includes(path) || path.startsWith("/check/") || path.startsWith("/join/");

  // A logged-out visitor (no login cookie, never logged in here) on a public page: nothing
  // below applies to them, so skip the login check. Most of these are bots and link
  // previews; this keeps them from using server time (Vercel CPU, 16 Dec 2026).
  if (isPublic && !hasLoginCookie(request)) return website(request) ?? NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(WAIT_MS.login) }) },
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
  // At most WAIT_MS.login in all: Supabase's own retries could go on for 30 s.
  const checked = await within(supabase.auth.getClaims(), WAIT_MS.login);
  const data = checked?.data;
  const claimsError = checked?.error ?? null;
  const claims = data?.claims;
  const user = claims?.sub ? { id: claims.sub, phone: String(claims.phone ?? "") } : null;

  // The login service didn't answer (28 Dec 2026): nobody knows if this login is good, so nothing is opened and nobody is sent
  // to log in again. The cookies stay as they are; "Try again" carries on where he was.
  if (!user && !isPublic && (!checked || claimsError?.name === "AuthRetryableFetchError")) {
    const busy = request.nextUrl.clone();
    busy.pathname = "/busy.html";
    busy.search = "";
    return NextResponse.rewrite(busy, { status: 503, headers: { "Retry-After": "10", "Cache-Control": "no-store" } });
  }

  // A redirect must carry any refreshed login cookies, or the browser keeps
  // the old (now used-up) refresh token and the player gets logged out.
  const redirectTo = (target: URL) => {
    const r = NextResponse.redirect(target);
    for (const c of response.cookies.getAll()) r.cookies.set(c);
    return r;
  };

  // Remember that this browser was logged in (see WAS_LOGGED_IN).
  if (user && !request.cookies.get(WAS_LOGGED_IN)) {
    response.cookies.set(WAS_LOGGED_IN, "1", {
      httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: 400 * 24 * 60 * 60,
    });
  }

  // One browser login at a time (the newest wins), checked every few minutes; a
  // login waiting for its email code can only open that page.
  const sessionId = typeof claims?.session_id === "string" ? claims.session_id : null;
  // (Always on the login and landing pages: a page that finds nobody signed in sends
  // people there, so an ended login is caught at once instead of looping.)
  const recheck = request.cookies.get(SESSION_COOKIE)?.value !== sessionId || path === "/login" || path === "/";
  if (user && sessionId && path !== "/auth/ended" && recheck) {
    // No answer in time counts as an error: the page opens and it's asked again on the next one (the database checks every call anyway).
    const { data, error } = (await within(supabase.rpc("claim_session", { p_kind: "web" }), WAIT_MS.session)) ?? { data: null, error: true };
    const state = (data ?? {}) as { ended?: boolean; banned?: boolean; check?: string | null };
    if (!error && state.ended) {
      const ended = request.nextUrl.clone();
      ended.pathname = "/auth/ended";
      ended.search = state.banned ? "?banned=1" : "";
      return redirectTo(ended);
    }
    if (!error && state.check === "dormant") {
      if (!BEFORE_EMAIL_CODE.includes(path) && !path.startsWith("/check/")) {
        const check = request.nextUrl.clone();
        check.pathname = "/email-check";
        check.search = "";
        return redirectTo(check);
      }
    } else if (!error) {
      response.cookies.set(SESSION_COOKIE, sessionId, {
        httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: SESSION_RECHECK_SECONDS,
      });
    }
  }

  // This login was ended elsewhere (a newer login, "Log out everywhere", a number
  // change): clear it and say so, instead of a plain login page.
  // (Supabase answers "session missing" when a token's login no longer exists.)
  // (Or the browser already dropped the ended login by itself, but this browser was logged in and nobody logged out.)
  const droppedLogin = !user && !claimsError && Boolean(request.cookies.get(WAS_LOGGED_IN));
  if (!user && !isPublic && (droppedLogin || (claimsError && (claimsError.name === "AuthSessionMissingError" || loginEnded(claimsError))))) {
    const ended = request.nextUrl.clone();
    ended.pathname = "/auth/ended";
    ended.search = "";
    return redirectTo(ended);
  }
  if (!user && !isPublic) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = "";
    login.searchParams.set("next", path);
    return redirectTo(login);
  }
  if (!user) {
    const shown = website(request);
    if (shown) {
      // Cookies that clear a login that has ended still go to the browser.
      for (const c of response.cookies.getAll()) shown.cookies.set(c);
      return shown;
    }
  }
  // Signed-in people skip the landing and login pages (page loads only: the login
  // form's own "after login" step is a POST to /login).
  if (user && (path === "/login" || path === "/") && request.method === "GET") {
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
  // Last seen: page loads only, at most once an hour per browser, after the response (never slows the page).
  if (user && request.method === "GET" && !request.cookies.get(SEEN_COOKIE)) {
    response.cookies.set(SEEN_COOKIE, "1", {
      httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: SEEN_EVERY_SECONDS,
    });
    const touch = Promise.resolve(supabase.rpc("touch_last_seen")).then(() => undefined, () => undefined);
    if (event) event.waitUntil(touch);
  }
  return response;
}

export const config = {
  // Everything except static files, images, the Supabase auth hook endpoint, the cron runs,
  // the uptime check (/api/health) and the mobile app's API (/api/v1 checks its own "Authorization: Bearer" login; cookies play no part).
  matcher: [
    "/((?!_next/static|_next/image|\\.well-known|favicon.ico|manifest.webmanifest|icon|apple-icon|api/auth/send-sms|api/cron|api/health|api/v1|api/whatsapp|monitoring|robots.txt|sitemap.xml|sw.js|offline.html|busy.html|start.html|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$).*)",
  ],
};
