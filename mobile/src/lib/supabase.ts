import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import { CONFIG } from "./config";
import { trackedFetch } from "./net";
import { LargeSecureStore } from "./secure-storage";

/**
 * The app's Supabase client: the same project and rules as the website (Beta or
 * Live). The login stays until the player logs out; it's refreshed while the app
 * is open and the refresh pauses in the background.
 */
export const supabase = createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, {
  auth: {
    storage: Platform.OS === "web" ? undefined : new LargeSecureStore(),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  // Counts requests that never reached CricSplit, so screens say "You're offline" instead of going empty (4o).
  global: { fetch: trackedFetch },
});

AppState.addEventListener("change", (state) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
