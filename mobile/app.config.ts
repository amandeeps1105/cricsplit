import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Two copies of the app, picked by APP_VARIANT when building:
 *  - beta (default): "CricSplit Beta", com.cricsplit.app.beta, Beta Supabase, gold "test data" strip.
 *  - live: "CricSplit", com.cricsplit.app, Live Supabase.
 * Package names never change. Only public values go in the app (project URL and
 * publishable key); never a secret. The Sentry address (DSN) comes from the build
 * environment (EXPO_PUBLIC_SENTRY_DSN, set on expo.dev), and is public too.
 */
const VARIANT = process.env.APP_VARIANT === "live" ? "live" : "beta";

const ENV = {
  beta: {
    name: "CricSplit Beta",
    id: "com.cricsplit.app.beta",
    scheme: "cricsplitbeta",
    site: "https://beta.cricsplit.com",
    supabaseUrl: "https://mmzgbenqvbfgwjmcrrsu.supabase.co",
    supabaseKey: "sb_publishable_i_kqV4913zGKerXpBhyvZQ_MNnBRpKH",
  },
  live: {
    name: "CricSplit",
    id: "com.cricsplit.app",
    scheme: "cricsplit",
    site: "https://cricsplit.com",
    supabaseUrl: "https://uejvmedrrmaknmnfeqcj.supabase.co",
    supabaseKey: "sb_publishable_2TA5XlRrecZoV4dOJMV2lg_aKjQYHxA",
  },
} as const;

/** The Expo project (expo.dev → CricSplit account → cricsplit project → Project ID). */
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID ?? "";

export default ({ config }: ConfigContext): ExpoConfig => {
  const env = ENV[VARIANT];
  return {
    ...config,
    name: env.name,
    slug: "cricsplit",
    owner: "cricsplit",
    version: "0.1.0",
    orientation: "portrait",
    icon: "./assets/icon.png",
    // Deep links are reserved, not wired yet. Separate schemes so Beta and Live can sit side by side.
    scheme: env.scheme,
    userInterfaceStyle: "automatic",
    backgroundColor: "#0c1016",
    ios: {
      bundleIdentifier: env.id,
      supportsTablet: false,
      config: { usesNonExemptEncryption: false },
    },
    android: {
      package: env.id,
      adaptiveIcon: {
        backgroundColor: "#0c1016",
        foregroundImage: "./assets/android-icon-foreground.png",
        backgroundImage: "./assets/android-icon-background.png",
        monochromeImage: "./assets/android-icon-monochrome.png",
      },
      // Only what the app needs: the internet (added by default). No contacts, camera or location yet.
      blockedPermissions: ["android.permission.RECORD_AUDIO", "android.permission.SYSTEM_ALERT_WINDOW"],
    },
    plugins: [
      "expo-router",
      "expo-secure-store",
      "expo-font",
      "expo-web-browser",
      [
        "expo-splash-screen",
        { image: "./assets/splash-icon.png", imageWidth: 140, backgroundColor: "#0c1016", resizeMode: "contain" },
      ],
      // Source maps go to Sentry only when the build has SENTRY_AUTH_TOKEN (set on expo.dev, never in the code).
      ["@sentry/react-native", { disableAutoUpload: !process.env.SENTRY_AUTH_TOKEN }],
    ],
    experiments: { typedRoutes: true },
    extra: {
      variant: VARIANT,
      site: env.site,
      supabaseUrl: env.supabaseUrl,
      supabaseKey: env.supabaseKey,
      sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? "",
      ...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}),
    },
  };
};
