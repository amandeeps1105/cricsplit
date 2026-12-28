import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/supabase/env";
import { bearerToken, parseAppHeader, type AppInfo } from "./api-helpers";
import { serverLog } from "./log";
import { watchedFetch } from "./watched-fetch";

/**
 * The mobile app's API (/api/v1/...). The app sends its Supabase login token as
 * "Authorization: Bearer <access token>"; we build a Supabase client that acts as
 * that player (never the service key), so the database applies exactly the same
 * rules as for the website. Anything without a valid login gets 401.
 *
 * Use the same functions as the server actions (src/lib/server/<area>.ts), so the
 * rules and the messages people see are identical on the web and in the app.
 */

export interface ApiContext {
  supabase: SupabaseClient;
  /** The Supabase Auth user id (the token's `sub`). */
  authUserId: string;
  app: AppInfo | null;
}

const NO_STORE = { "Cache-Control": "no-store" };

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: NO_STORE });
}

/** The same words the website shows; never a stack trace. */
export const apiError = (error: string, status = 400) => json({ error }, status);

const NOT_LOGGED_IN = "Please log in again.";

/** A Supabase client acting as the player whose token this is, or null if the token isn't a valid login. */
export async function clientForToken(token: string): Promise<{ supabase: SupabaseClient; authUserId: string } | null> {
  const { url, key } = supabaseEnv();
  const supabase = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` }, fetch: watchedFetch },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  // Verifies the token (locally with the project's signing keys, or by asking Supabase Auth).
  const { data, error } = await supabase.auth.getClaims(token);
  const claims = data?.claims;
  if (error || !claims?.sub || claims.role !== "authenticated") return null;
  return { supabase, authUserId: String(claims.sub) };
}

/** Body as a JSON object, or null if it isn't one. */
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const v: unknown = await request.json();
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Wraps a route handler: checks the login, records the app version in the logs
 * (route, status, time, app version; no personal data) and turns crashes into
 * the usual friendly message.
 */
export function apiRoute(handler: (request: Request, ctx: ApiContext) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    const started = Date.now();
    const app = parseAppHeader(request.headers.get("x-cricsplit-app"));
    const route = new URL(request.url).pathname;
    let response: Response;
    try {
      const token = bearerToken(request.headers.get("authorization"));
      const auth = token ? await clientForToken(token) : null;
      response = auth ? await handler(request, { ...auth, app }) : apiError(NOT_LOGGED_IN, 401);
    } catch (e) {
      serverLog(`api/v1 error ${route} ${e instanceof Error ? e.name : "unknown"}`, { area: "app-api", route });
      response = apiError("Something went wrong. Please try again.", 500);
    }
    console.info(JSON.stringify({
      api: route, method: request.method, status: response.status, ms: Date.now() - started,
      app: app ? `${app.version} (${app.platform})` : null,
    }));
    return response;
  };
}
