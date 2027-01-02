import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { Linking, Platform } from "react-native";
import { bellTarget } from "@/lib/bell-link";
import { CONFIG } from "@/lib/config";
import { freshFor, queryClient } from "@/lib/query";
import { forgetPushToken, markRead, registerPushToken } from "@/lib/actions";

/**
 * Push notifications (owner, 29 Dec 2026; app 0.6.0): every bell item also pops up on the phone. The database sends them
 * (supabase/migrations/20261229200000_push_notifications.sql); the app only registers this phone and opens what's tapped.
 * Four groups can be switched off in Profile; Account safety can't. The lock screen follows the phone's own privacy setting.
 */

/** Android channels, one per group (the database sends each push on its group's channel). */
export const PUSH_GROUPS = [
  { id: "payments", name: "Payments", hint: "Payments to approve, approved, not received or reversed" },
  { id: "matches", name: "Matches and dues", hint: "Dues shared, reminders, changed amounts, Who's playing" },
  { id: "team", name: "Team", hint: "Added, removed, roles, join requests, disputes" },
  { id: "cricsplit", name: "CricSplit", hint: "Team requests and news from CricSplit" },
] as const;
export type PushGroup = (typeof PUSH_GROUPS)[number]["id"];

const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId;
let myToken: string | null = null;

// A pop-up shows even while CricSplit is open; the bell and the screen in front update at the same moment.
if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => {
      void queryClient.invalidateQueries();
      return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false };
    },
  });
}

async function makeChannels() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("account", {
    name: "Account safety", description: "Changes to your number, email or logins. Always on.", importance: AndroidImportance.HIGH,
  });
  for (const g of PUSH_GROUPS) {
    await Notifications.setNotificationChannelAsync(g.id, {
      name: g.name, description: g.hint,
      importance: g.id === "payments" ? AndroidImportance.HIGH : AndroidImportance.DEFAULT,
    });
  }
}

/** Whether the phone lets CricSplit show notifications. */
export async function pushAllowed() {
  if (Platform.OS === "web") return false;
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Ask (once, Android 13+ and iPhone show the phone's own question), then register this phone with the database. */
export async function registerForPush(ask = true) {
  if (Platform.OS === "web" || !projectId) return false;
  try {
    await makeChannels();
    let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (!granted && ask && canAskAgain) ({ granted } = await Notifications.requestPermissionsAsync());
    if (!granted) return false;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const r = await registerPushToken(token, Platform.OS === "ios" ? "ios" : "android");
    if (r.ok) myToken = token;
    return !!r.ok;
  } catch {
    // No Google Play services, or push isn't set up for this build: the bell still works.
    return false;
  }
}

/** Logging out: no more pushes to this phone. Before the session ends (it needs the login). */
export async function forgetThisPhone() {
  if (!myToken) return;
  const t = myToken;
  myToken = null;
  await forgetPushToken(t).catch(() => {});
}

export const openPhoneSettings = () => void Linking.openSettings().catch(() => {});

/** Open what a tapped notification is about, and mark it read (same as tapping it in the bell). */
function openLink(data: Record<string, unknown> | undefined) {
  if (typeof data?.id === "string") void markRead(data.id).then(() => queryClient.invalidateQueries({ queryKey: ["bell"] })).catch(() => {});
  const link = data?.link;
  const t = bellTarget(typeof link === "string" ? link : null);
  if ("app" in t) { freshFor(t.app); router.push(t.app as never); }
  else void Linking.openURL(`${CONFIG.site}${t.web}`);
}

/** Signed in: register this phone and open tapped notifications, including the one that started the app. */
export function usePush(signedIn: boolean, loggedOut = false) {
  // The phone remembers the last tapped notification until it's told to forget it. One that was opened already, or tapped before
  // a login, must not open again for whoever logs in next (2 Jan 2027).
  const afterLogin = useRef(false);
  useEffect(() => {
    if (Platform.OS === "web") return;
    if (loggedOut) { afterLogin.current = true; forgetLastTap(); return; }
    if (!signedIn) return;
    void registerForPush();
    const last = afterLogin.current ? null : Notifications.getLastNotificationResponse();
    afterLogin.current = false;
    forgetLastTap();
    if (last) openLink(last.notification.request.content.data);
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      forgetLastTap();
      openLink(r.notification.request.content.data);
    });
    return () => sub.remove();
  }, [signedIn, loggedOut]);
}
function forgetLastTap() {
  try { Notifications.clearLastNotificationResponse(); } catch { /* nothing to forget */ }
}
