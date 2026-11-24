import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { BetaStrip } from "@/components/pavilion";
import { UpdateRequired } from "@/components/UpdateRequired";
import { queryClient } from "@/lib/query";
import { initSentry, Sentry } from "@/lib/sentry";
import { SessionProvider, useAppSession } from "@/lib/session";
import { ThemeProvider, useColors } from "@/theme/colors";
import { FONT_FILES } from "@/theme/fonts";

initSentry();
SplashScreen.preventAutoHideAsync().catch(() => {});

/** The first part of the route for every signed-in screen (the gate's "home"). */
const SIGNED_IN = new Set(["(tabs)", "team", "notifications", "match", "new", "help", "account", "admin"]);

/**
 * Every screen sits behind the same gates as the website: too old an app →
 * "Please update"; not logged in → Login; on hold → On hold; no consent yet →
 * Welcome; otherwise Home. Screens that don't apply are taken out of the stack.
 */
function Gated() {
  const { gate } = useAppSession();
  const router = useRouter();
  const segments = useSegments();
  const c = useColors();

  // Move to the right screen whenever the gate changes (login, logout, Welcome done...).
  useEffect(() => {
    if (gate === "loading" || gate === "update") return;
    const here = segments[0] as string | undefined;
    if (gate === "home") {
      if (!here || !SIGNED_IN.has(here)) router.replace("/home");
    } else if (here !== gate) {
      router.replace(`/${gate}`);
    }
  }, [gate, segments, router]);

  // Logged out (or someone else logged in): forget the last player's screens.
  useEffect(() => {
    if (gate === "login") queryClient.clear();
  }, [gate]);

  useEffect(() => {
    if (gate !== "loading") SplashScreen.hideAsync().catch(() => {});
  }, [gate]);

  if (gate === "update") return <UpdateRequired />;
  // Until we know who's here, keep the splash: mounting the screens early would drop a
  // link the app was opened with (a notification, /team/...) before the gate allows it.
  if (gate === "loading") return <View style={{ flex: 1, backgroundColor: c.chalk }} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.chalk }}>
      <StatusBar style={c.dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.chalk }, animation: "fade" }}>
        <Stack.Protected guard={gate === "login"}>
          <Stack.Screen name="login" />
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
          <Stack.Screen name="new" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="team/[id]/match/new" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="match/[id]/index" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="team/[id]/pay" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="help" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="account/number" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="account/delete" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="team/[id]/payments" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="match/[id]/edit" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="match/[id]/cost/new" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="match/[id]/cost/[costId]" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="admin/index" options={{ animation: "slide_from_right" }} />
        </Stack.Protected>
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
        <QueryClientProvider client={queryClient}>
          <SessionProvider>
            <Gated />
          </SessionProvider>
        </QueryClientProvider>
      </SafeAreaView>
  );
}

export default Sentry.wrap(RootLayout);
