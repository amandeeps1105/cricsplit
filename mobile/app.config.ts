import type { ConfigContext, ExpoConfig } from "expo/config";
import { AndroidConfig, withAndroidManifest, withStringsXml, type ConfigPlugin } from "expo/config-plugins";

/**
 * Always left to right (security round, group 4): on a phone set to Urdu or Arabic, Android would otherwise flip the
 * layout (money rows, the tab bar, back arrows). CricSplit is English-only, so it never mirrors. iPhones follow the app's
 * own languages (English only), and src/app/_layout.tsx tells React Native the same at start-up.
 */
const withLeftToRight: ConfigPlugin = (cfg) => withAndroidManifest(cfg, (c) => {
  const app = c.modResults.manifest.application?.[0];
  if (app) app.$["android:supportsRtl"] = "false";
  return c;
});

/**
 * Google's text reader (modules/shared-picture) starts itself with the app. Taken out: our module starts it the first time a
 * screenshot is shared into CricSplit, so it runs, and tells Google it did, only then. The Privacy notice says so.
 */
const withReaderOnlyWhenUsed: ConfigPlugin = (cfg) => withAndroidManifest(cfg, (c) => {
  const { manifest } = c.modResults;
  manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";
  const app = manifest.application?.[0] as { provider?: { $: Record<string, string> }[] } | undefined;
  if (app) {
    const name = "com.google.mlkit.common.internal.MlKitInitProvider";
    app.provider = [...(app.provider ?? []).filter((p) => p.$["android:name"] !== name),
      { $: { "android:name": name, "android:authorities": "${applicationId}.mlkitinitprovider", "tools:node": "remove" } }];
  }
  return c;
});

/**
 * Receiving a shared picture (0.7.0): the address expo-sharing opens the app with. Its own plugin isn't used: it puts MainActivity in
 * Android's Share list, which then opens inside the payment app's window. Our ShareActivity is there instead
 * (modules/shared-picture/android/src/main/AndroidManifest.xml).
 */
const withShareScheme: ConfigPlugin<string> = (cfg, scheme) => withStringsXml(cfg, (c) => {
  c.modResults = AndroidConfig.Strings.setStringItem([{ $: { name: "share_into_scheme", translatable: "false" }, _: scheme }], c.modResults);
  return c;
});

/** Only for a test copy that talks to the local test server over plain http (PREVIEW_SITE); never in a build for phones. */
const withLocalServer: ConfigPlugin = (cfg) => (process.env.PREVIEW_SITE?.startsWith("http://localhost") ? withAndroidManifest(cfg, (c) => {
  const app = c.modResults.manifest.application?.[0];
  if (app) app.$["android:usesCleartextTraffic"] = "true";
  return c;
}) : cfg);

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

/**
 * Website pages the app opens itself (Android App Links). Android matches the whole path; "."
 * is any one character, so a 36-character team or match id is spelled out exactly and
 * /teams/<id>/settings (not in the app) still opens on the website. Keep in step with
 * src/app/+native-intent.tsx (which turns these into app screens).
 */
const ID = "....................................";
const APP_LINK_PATHS = [
  { path: "/dashboard" }, { path: "/notifications" }, { path: "/activity" }, { path: "/payments" }, { path: "/teams" },
  { pathPattern: `/teams/${ID}` }, { pathPattern: `/teams/${ID}/pay` }, { pathPattern: `/teams/${ID}/payments` },
  { pathPattern: `/teams/${ID}/players` }, { pathPattern: `/matches/${ID}` }, { pathPattern: `/playing/${ID}` },
];

/** The Expo project: expo.dev → cricsplits-team → cricsplit → Project details (not a secret). */
const EAS_PROJECT_ID = "464e2d9f-e247-48b7-b279-b4ac1bea96cb";

export default ({ config }: ConfigContext): ExpoConfig => {
  const env = ENV[VARIANT];
  return withShareScheme(withLocalServer(withReaderOnlyWhenUsed(withLeftToRight({
    ...config,
    name: env.name,
    slug: "cricsplit",
    owner: "cricsplits-team",
    version: "0.7.0",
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
      // Android's predictive back (0.6.0): swiping back shows the screen behind before letting go.
      predictiveBackGestureEnabled: true,
      // Push notifications (0.6.0): Firebase's file for this app comes from an EAS file variable on expo.dev
      // (GOOGLE_SERVICES_JSON), never from the code. Without it the build still works, just with no pop-ups.
      ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
      adaptiveIcon: {
        backgroundColor: "#0c1016",
        foregroundImage: "./assets/android-icon-foreground.png",
        backgroundImage: "./assets/android-icon-background.png",
        monochromeImage: "./assets/android-icon-monochrome.png",
      },
      // Only what the app needs: the internet (added by default). No contacts, camera, microphone or location.
      blockedPermissions: ["android.permission.RECORD_AUDIO", "android.permission.SYSTEM_ALERT_WINDOW", "android.permission.CAMERA"],
      // App Links (4 Dec 2026): links to these website pages open the app when it's installed
      // (the site proves the app is ours in /.well-known/assetlinks.json). Only screens the app
      // has: login, number-change and other links keep opening on the website.
      intentFilters: [{
        action: "VIEW",
        autoVerify: true,
        category: ["BROWSABLE", "DEFAULT"],
        data: APP_LINK_PATHS.map((p) => ({ scheme: "https", host: new URL(env.site).host, ...p })),
      }],
    },
    plugins: [
      "expo-router",
      "expo-secure-store",
      "expo-font",
      "expo-web-browser",
      // App icon shortcuts (Pay, New match, Collect); set while the app runs (src/lib/native.ts).
      // Their pictures (scripts/shortcut-icons.mjs): white on CricSplit's green, clear on a light and a dark menu.
      ["expo-quick-actions", { androidIcons: Object.fromEntries(["pay", "match", "collect"].map((n) => [`shortcut_${n}`,
        { foregroundImage: `./assets/shortcut-${n}.png`, backgroundColor: "#0a7a4d" }])) }],
      // No white strip behind the phone's own buttons: the grass runs to the very bottom (owner, 30 Dec 2026).
      ["expo-navigation-bar", { enforceContrast: false }],
      // Push notifications (scripts/notification-icons.mjs). The small icon: the split ball, in the logo's colours. Android itself
      // turns small icons into one flat colour on most phones; the coloured logo is the large icon, beside the words.
      ["expo-notifications", { icon: "./assets/notification-icon.png", largeIcon: "./assets/logo.png", color: "#c9392d" }],
      // Profile photos come from the photo library only (no camera or microphone).
      ["expo-image-picker", { photosPermission: "CricSplit uses your photos so you can choose a profile picture.", cameraPermission: false, microphonePermission: false }],
      // Paying by QR: "Save QR to gallery" only adds a picture (never reads other photos or their locations).
      ["expo-media-library", {
        photosPermission: "CricSplit uses your photos so you can choose a profile picture.",
        savePhotosPermission: "CricSplit saves the payment QR code to your photos, so you can scan it in your UPI app.",
        isAccessMediaLocationEnabled: false,
        granularPermissions: ["photo"],
      }],
      [
        "expo-splash-screen",
        // The launch frame: split ball with "CricSplit" below (scripts/app-splash-icon.mjs). The opening animation
        // (src/components/Splash.tsx) draws the same picture at the same size and carries on from it.
        { image: "./assets/splash-icon.png", imageWidth: 184, backgroundColor: "#0c1016", resizeMode: "contain" },
      ],
      // Source maps go to Sentry only when the build has SENTRY_AUTH_TOKEN (set on expo.dev, never in the code).
      ["@sentry/react-native", { disableAutoUpload: !process.env.SENTRY_AUTH_TOKEN }],
    ],
    experiments: { typedRoutes: true },
    extra: {
      variant: VARIANT,
      // PREVIEW_* only for the browser preview against the local test copy (mobile/preview/README.md); never in a phone build.
      site: process.env.PREVIEW_SITE ?? env.site,
      supabaseUrl: process.env.PREVIEW_SUPABASE_URL ?? env.supabaseUrl,
      supabaseKey: process.env.PREVIEW_SUPABASE_KEY ?? env.supabaseKey,
      sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? "",
      eas: { projectId: EAS_PROJECT_ID },
    },
  }))), env.scheme);
};
