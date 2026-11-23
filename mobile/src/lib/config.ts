import Constants from "expo-constants";
import { Platform } from "react-native";

/** Values baked in by app.config.ts for this copy of the app (beta or live). All public. */
const extra = (Constants.expoConfig?.extra ?? {}) as {
  variant?: "beta" | "live"; site?: string; supabaseUrl?: string; supabaseKey?: string; sentryDsn?: string;
};

export const CONFIG = {
  variant: extra.variant === "live" ? "live" : "beta",
  site: extra.site ?? "https://beta.cricsplit.com",
  supabaseUrl: extra.supabaseUrl ?? "",
  supabaseKey: extra.supabaseKey ?? "",
  sentryDsn: extra.sentryDsn ?? "",
  /** This app's version, e.g. "0.1.0". */
  version: Constants.expoConfig?.version ?? "0.0.0",
  platform: (Platform.OS === "ios" ? "ios" : "android") as "android" | "ios",
} as const;

export const IS_BETA = CONFIG.variant === "beta";

/** Sent with every call to our own server (/api/v1), e.g. "0.1.0 (android)". */
export const APP_HEADER = `${CONFIG.version} (${CONFIG.platform})`;
