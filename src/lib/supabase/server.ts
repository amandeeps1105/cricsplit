import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { watchedFetch } from "@/lib/server/watched-fetch";
import { SESSION_COOKIE_OPTIONS, supabaseEnv } from "./env";

/** Supabase client for server components, server actions and route handlers, acting as the signed-in user. */
export async function createClient() {
  const cookieStore = await cookies(); // first, so pages using this are always rendered per request
  const { url, key } = supabaseEnv();
  return createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    global: { fetch: watchedFetch },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a server component: cookies are refreshed by the middleware instead.
        }
      },
    },
  });
}
