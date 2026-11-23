/**
 * Which screen a player may see, in the same order as the website
 * (src/middleware.ts, src/app/dashboard/page.tsx): not logged in → Login;
 * on hold → On hold; no consent yet → Welcome; otherwise Home.
 * The database decides each fact; this only picks the screen.
 */
export type Gate = "loading" | "update" | "login" | "on-hold" | "welcome" | "home";

export interface GateFacts {
  /** Still finding out (reading the login, profile or app versions). */
  loading: boolean;
  /** This app is older than the oldest allowed version (app_config). */
  updateRequired: boolean;
  loggedIn: boolean;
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
  if (!f.loggedIn || !f.hasProfile) return "login";
  if (f.onHold) return "on-hold";
  if (!f.consented) return "welcome";
  return "home";
}
