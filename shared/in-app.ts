/**
 * Links opened from WhatsApp (and Facebook/Instagram) can open inside that app's own browser,
 * where the player isn't logged in and saving the QR may not work (owner, 4 Dec 2026).
 * These apps name themselves in the browser's user agent, so the website can tell.
 *
 * - Android: the page passes itself to the phone, which opens the CricSplit app if it's
 *   installed (App Links) or else the phone's normal browser (Chrome, Samsung Internet...).
 * - iPhone: Apple lets no page leave by itself, so a short hint says how.
 *
 * WhatsApp on iPhone can also use Safari's own sheet, which looks like Safari to the page:
 * then nothing shows, and nothing needs to (it shares Safari's logins).
 */

export type InApp = { app: string; os: "android" | "ios" } | null;

const APPS: [RegExp, string][] = [
  [/WhatsApp/i, "WhatsApp"],
  [/Instagram/i, "Instagram"],
  [/FBAN|FBAV|FB_IAB|FBIOS/i, "Facebook"],
];

/**
 * Any Android app's built-in browser (an Android "WebView") carries "; wv)" in its user agent;
 * Chrome, Samsung Internet and the other real browsers don't. WhatsApp's own browser on Android
 * doesn't name itself (owner's phone, 4 Dec 2026), so this is what catches it. CricSplit's own
 * app uses a WebView only for the login check page, which handOffAllowed() leaves out.
 */
const ANDROID_WEBVIEW = /Android.*;\s*wv\)/i;

export function inAppBrowser(ua: string): InApp {
  const hit = APPS.find(([re]) => re.test(ua));
  if (/Android/i.test(ua)) {
    if (hit) return { app: hit[1], os: "android" };
    return ANDROID_WEBVIEW.test(ua) ? { app: "another app", os: "android" } : null;
  }
  if (hit && /iPhone|iPad|iPod/i.test(ua)) return { app: hit[1], os: "ios" };
  return null;
}

/**
 * An Android link that hands this page to the phone: the CricSplit app when it's installed and
 * linked to this site, otherwise the default browser. `fallback` is where a phone that can't
 * open it goes (the same page).
 */
export function androidHandOff(url: string): string {
  const u = new URL(url);
  const fallback = encodeURIComponent(u.toString());
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${fallback};end`;
}

/** Pages where the hand-off must not run: the app's own login check runs inside the app. */
export function handOffAllowed(pathname: string): boolean {
  return !pathname.startsWith("/bot-check") && !pathname.startsWith("/api/");
}
