"use client";

import { createBrowserClient } from "@supabase/ssr";
import { SESSION_COOKIE_OPTIONS, supabaseEnv } from "./env";

/** Supabase client for the browser. Uses the public key; data is protected by the database rules. */
export function createClient() {
  const { url, key } = supabaseEnv();
  return createBrowserClient(url, key, { cookieOptions: SESSION_COOKIE_OPTIONS });
}
