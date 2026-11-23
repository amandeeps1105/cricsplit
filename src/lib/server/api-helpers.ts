/**
 * Small pure helpers for the mobile app's /api/v1 routes (no Next or Supabase
 * imports, so they can be unit-tested). See src/lib/server/api.ts.
 */

/** The login token from "Authorization: Bearer <token>", or null. Only JWT-shaped values count. */
export function bearerToken(header: string | null | undefined): string | null {
  const m = /^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\s*$/.exec(header ?? "");
  return m ? m[1] : null;
}

export interface AppInfo {
  version: string;
  platform: "android" | "ios";
}

/** "X-CricSplit-App: 1.0.3 (android)" -> { version: "1.0.3", platform: "android" }. Anything else: null. */
export function parseAppHeader(header: string | null | undefined): AppInfo | null {
  const m = /^\s*(\d{1,4}\.\d{1,4}\.\d{1,4})\s*\((android|ios)\)\s*$/i.exec(header ?? "");
  return m ? { version: m[1], platform: m[2].toLowerCase() as AppInfo["platform"] } : null;
}

/** A string field from a JSON body (trimmed), or "" when missing or not a string. */
export function field(body: Record<string, unknown> | null, key: string): string {
  const v = body?.[key];
  return typeof v === "string" ? v.trim() : "";
}

/** A list of strings from a JSON body; non-strings are dropped. */
export function fieldList(body: Record<string, unknown> | null, key: string): string[] {
  const v = body?.[key];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()) : [];
}
