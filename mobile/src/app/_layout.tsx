import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { useFonts } from "expo-font";
import { Stack, useRouter, useSegments } from "expo-router";
import { usePush } from "@/lib/push";
import * as SplashScreen from "expo-splash-screen";
import { NavigationBar } from "expo-navigation-bar";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { I18nManager, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { HoldStrip } from "@/components/HoldStrip";
import { BetaStrip } from "@/components/pavilion";
import { Splash } from "@/components/Splash";
import { UpdateRequired } from "@/components/UpdateRequired";
import { nextScreen } from "@/lib/gate";
import { preloadTabs, wirePrefetch } from "@/lib/prefetch";
import { persistOptions, queryClient } from "@/lib/query";
import { finishShared, sharedNow, tidyShared } from "@/lib/shared-picture";
import { resetSpeed } from "@/lib/speed";
import { useSplashState } from "@/lib/splash";
import { initSentry, Sentry } from "@/lib/sentry";
import { SessionProvider, useAppSession } from "@/lib/session";
import { ThemeProvider, useColors } from "@/theme/colors";
import { FONT_FILES } from "@/theme/fonts";

initSentry();
SplashScreen.preventAutoHideAsync().catch(() => {});
// Never mirror the layout on phones set to Urdu or Arabic (security round, group 4; see withLeftToRight in app.config.ts).
I18nManager.allowRTL(false);
I18nManager.forceRTL(false);
wirePrefetch();

/**
 * Every screen sits behind the same gates as the website: too old an app →
 * "Please update"; not logged in → Login; number unused 6 months → Confirm it's you
 * (email code); on hold → On hold; no consent yet →
 * Welcome; otherwise Home. Screens that don't apply are taken out of the stack.
 */
function Gated() {
  const { gate } = useAppSession();
  const router = useRouter();
  const segments = useSegments();
  const c = useColors();

  // From the login screen until Home: the next signed-in page is Home, not one that was open before.
  const loggingIn = useRef(false);
  // Move to the right screen whenever the gate changes (login, logout, Welcome done...).
  useEffect(() => {
    if (gate === "login") loggingIn.current = true;
    const justLoggedIn = gate === "home" && loggingIn.current;
    const to = nextScreen({ gate, here: segments[0] as string | undefined, justLoggedIn, shareWaiting: sharedNow().status !== "none" });
    if (!to) return;
    if (justLoggedIn) {
      loggingIn.current = false;
      if (router.canDismiss()) router.dismissAll();
    }
    router.replace(to as never);
  }, [gate, segments, router]);

  // Logged out (or someone else logged in): forget the last player's screens, on the phone too.
  // Logged in: read the four tabs ahead.
  useEffect(() => {
    if (gate === "login") { queryClient.clear(); resetSpeed(); }
    if (gate === "home") void preloadTabs();
  }, [gate]);

  // A screenshot shared before he logged in waits for him; one left over at logout goes, so the next person never sees it.
  useEffect(() => { tidyShared(); }, []);
  const wasIn = useRef(false);
  useEffect(() => {
    if (gate === "login" && wasIn.current) { const s = sharedNow(); if (s.status !== "none") finishShared(s.id); }
    if (gate === "home" || gate === "login") wasIn.current = gate === "home";
  }, [gate]);

  // Android's launch screen stays until we know who's here and whether the opening animation
  // plays (it then takes the launch screen down itself, having drawn the same picture over it).
  const splash = useSplashState();
  useEffect(() => {
    if (gate !== "loading" && splash === "done") SplashScreen.hideAsync().catch(() => {});
  }, [gate, splash]);

  // Push notifications (0.6.0): register this phone once signed in, and open what's tapped.
  usePush(gate === "home", gate === "login");
  if (gate === "update") return <UpdateRequired />;
  // Until we know who's here, keep the splash: mounting the screens early would drop a
  // link the app was opened with (a notification, /team/...) before the gate allows it.
  if (gate === "loading") return <View style={{ flex: 1, backgroundColor: c.chalk }} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.chalk }}>
      <StatusBar style={c.dark ? "light" : "dark"} />
      <NavigationBar style={c.dark ? "light" : "dark"} />
      {gate === "home" && <HoldStrip />}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.chalk }, animation: "fade" }}>
        <Stack.Protected guard={gate === "login"}>
          <Stack.Screen name="login" />
        </Stack.Protected>
        <Stack.Protected guard={gate === "email-check"}>
          <Stack.Screen name="email-check" />
        </Stack.Protected>
        <Stack.Protected guard={gate === "on-hold"}>
          <Stack.Screen name="on-hold" />
        </Stack.Protected>
        <Stack.Protected guard={gate === "welcome"}>
          <Stack.Screen name="welcome" />
        </Stack.Protected>
        <Stack.Protected guard={gate === "home"}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="team/[id]/index" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="team/[id]/squad" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="team/new" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="notifications" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="activity" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="new" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="team/[id]/match/new" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="match/[id]/index" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="team/[id]/pay" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="shared" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="help" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="account/number" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="account/delete" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="account/logins" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="account/reports" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="report" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="team/[id]/payments" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="match/[id]/edit" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="match/[id]/split" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="playing/[id]/index" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="playing/[id]/edit" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="team/[id]/playing/new" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="match/[id]/cost/new" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="match/[id]/cost/[costId]" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="admin/index" options={{ animation: "slide_from_right" }} />
        </Stack.Protected>
        <Stack.Screen name="legal/[doc]" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="index" />
      </Stack>
    </View>
  );
}

function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  // Fonts are bundled with the app, so this is a moment; if they ever fail, carry on with the system font.
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Frame />
        <Splash />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** The status bar area takes the top of the sky's colour, so the sky runs up to the top edge. */
function Frame() {
  const c = useColors();
  return (
      <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.sky1 }}>
        <BetaStrip />
        <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
          <SessionProvider>
            <Gated />
          </SessionProvider>
        </PersistQueryClientProvider>
      </SafeAreaView>
  );
}

export default Sentry.wrap(RootLayout);
