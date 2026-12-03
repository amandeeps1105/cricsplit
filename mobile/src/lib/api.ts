import { APP_HEADER, CONFIG } from "./config";
import { supabase } from "./supabase";

const SOMETHING_WRONG = "Something went wrong. Please try again.";

/**
 * Calls our own server (/api/v1/...) for the few things the database can't do on
 * its own (WhatsApp and email messages). Sends the player's login; answers are
 * { ok: true, ... } or { error: "<the website's words>" }. See docs/MOBILE-API.md.
 */
export async function api<T extends object = { ok: true }>(
  path: `/api/v1/${string}`, init: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<(T & { error?: undefined }) | { error: string; status?: number }> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { error: "Please log in again." };
  try {
    const res = await fetch(`${CONFIG.site}${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: {
        authorization: `Bearer ${token}`,
        "x-cricsplit-app": APP_HEADER,
        ...(init.body ? { "content-type": "application/json" } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!json) return { error: SOMETHING_WRONG, status: res.status };
    // status: 401 means this login no longer works (ended elsewhere, or the account was banned).
    if (!res.ok || json.error) return { error: json.error ?? SOMETHING_WRONG, status: res.status };
    return json as T & { error?: undefined };
  } catch {
    return { error: "No internet connection. Check it and try again." };
  }
}
