/**
 * Which screen a player may see, in the same order as the website
 * (src/middleware.ts, src/app/dashboard/page.tsx): not logged in → Login;
 * a number unused for 6 months → Confirm it's you (email code); on hold → On hold;
 * no consent yet → Welcome; otherwise Home.
 * The database decides each fact; this only picks the screen.
 */
export type Gate = "loading" | "update" | "login" | "email-check" | "on-hold" | "welcome" | "home";

export interface GateFacts {
  /** Still finding out (reading the login, profile or app versions). */
  loading: boolean;
  /** This app is older than the oldest allowed version (app_config). */
  updateRequired: boolean;
  loggedIn: boolean;
  /** The login check said this number hadn't been used for 6 months: an email code first (security round, group 2). */
  emailCheck?: boolean;
  /** my_hold returned a row. */
  onHold: boolean;
  /** profiles.history_consent_at is set. */
  consented: boolean;
  /** The login is linked to a profile (me() returned an id). */
  hasProfile: boolean;
}

export function gateFor(f: GateFacts): Gate {
  if (f.updateRequired) return "update";
  if (f.loading) return "loading";
  if (!f.loggedIn) return "login";
  // Until the email code, the database shows nothing (me() is empty), so this comes before the profile.
  if (f.emailCheck) return "email-check";
  if (!f.hasProfile) return "login";
  if (f.onHold) return "on-hold";
  if (!f.consented) return "welcome";
  return "home";
}

/**
 * Where to go now, or null to stay. Every login starts on Home, whatever was open before or whatever link the app was opened with
 * (owner, 2 Jan 2027: after a login the last person's page was in front once). Only a screenshot waiting to be submitted comes first.
 */
export function nextScreen(o: { gate: Gate; here: string | undefined; justLoggedIn: boolean; shareWaiting: boolean }): string | null {
  if (o.gate === "loading" || o.gate === "update") return null;
  if (o.here === "legal") return null; // Privacy and Terms open from any gate (Login, Welcome, Profile)
  if (o.gate !== "home") return o.here === o.gate ? null : `/${o.gate}`;
  if (!o.justLoggedIn && o.here && SIGNED_IN.has(o.here)) return null;
  return o.shareWaiting ? "/shared" : "/home";
}

/**
 * The first part of the route for every signed-in screen. A logged-in player on any other
 * screen is sent to Home, so every screen inside the "home" gate in app/_layout.tsx must be
 * listed here (src/__tests__/gate.test.ts checks this).
 */
export const SIGNED_IN = new Set([
  "(tabs)", "team", "notifications", "activity", "match", "new", "help", "account", "admin", "report", "playing", "shared",
]);
