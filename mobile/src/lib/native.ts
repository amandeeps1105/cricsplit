import * as Brightness from "expo-brightness";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import * as QuickActions from "expo-quick-actions";
import { useEffect } from "react";
import { Platform } from "react-native";

/**
 * Native touches for app 0.6.0 (owner, 29 Dec 2026): things a phone can do that the website can't.
 * Every one fails quietly: a phone that refuses simply doesn't get the extra.
 */

/**
 * While a payment QR code is on screen: the screen at full brightness and kept awake, so another phone's UPI app scans it
 * first time. Only this app's window gets brighter (no permission needed); the phone's own setting comes back on leaving.
 */
export function useQrScreen(on: boolean) {
  useEffect(() => {
    if (!on || Platform.OS === "web") return;
    let before: number | null = null;
    let live = true;
    void (async () => {
      try {
        before = await Brightness.getBrightnessAsync();
        if (live) await Brightness.setBrightnessAsync(1);
      } catch { /* not allowed on this phone: no matter */ }
      try { if (live) await activateKeepAwakeAsync("qr"); } catch { /* no matter */ }
    })();
    return () => {
      live = false;
      if (Platform.OS === "android") void Brightness.restoreSystemBrightnessAsync().catch(() => {});
      else if (before != null) void Brightness.setBrightnessAsync(before).catch(() => {});
      try { void deactivateKeepAwake("qr"); } catch { /* no matter */ }
    };
  }, [on]);
}

/** The app icon's long-press menu (Pay, New match, Collect). Captains and treasurers get New match and Collect. */
export async function setAppShortcuts(manage: { newMatch: string; collect: string } | null) {
  if (Platform.OS === "web") return;
  try {
    if (!(await QuickActions.isSupported())) return;
    await QuickActions.setItems([
      { id: "pay", title: "Pay", icon: Platform.OS === "ios" ? "symbol:indianrupeesign.circle" : "shortcut_pay", params: { href: "/payments" } },
      ...(manage ? [
        { id: "new-match", title: "New match", icon: Platform.OS === "ios" ? "add" : "shortcut_match", params: { href: manage.newMatch } },
        { id: "collect", title: "Collect", icon: Platform.OS === "ios" ? "symbol:tray.and.arrow.down" : "shortcut_collect", params: { href: manage.collect } },
      ] : []),
    ]);
  } catch { /* no shortcuts on this phone */ }
}

/** Clear the shortcuts on logging out, so the next person doesn't see them. */
export function clearAppShortcuts() {
  if (Platform.OS === "web") return;
  void QuickActions.setItems([]).catch(() => {});
}

/**
 * "Add to calendar": the phone's calendar app with the match filled in (Google Calendar's link opens the Calendar app on
 * Android, or the website). No calendar permission: nothing is written until he taps Save there himself.
 * `time` "HH:MM" India time; without it, an all-day event.
 */
export function calendarLink(o: { title: string; date: string; time?: string | null; hours?: number; place?: string | null; details?: string }) {
  const d = o.date.replace(/-/g, "");
  let dates: string;
  if (o.time) {
    const [h, m] = o.time.split(":").map(Number);
    // India is UTC+5:30 all year.
    const start = new Date(Date.UTC(Number(o.date.slice(0, 4)), Number(o.date.slice(5, 7)) - 1, Number(o.date.slice(8, 10)), h, m) - 330 * 60000);
    const end = new Date(start.getTime() + (o.hours ?? 4) * 3600000);
    const z = (x: Date) => x.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    dates = `${z(start)}/${z(end)}`;
  } else {
    const next = new Date(Date.UTC(Number(o.date.slice(0, 4)), Number(o.date.slice(5, 7)) - 1, Number(o.date.slice(8, 10)) + 1));
    dates = `${d}/${next.toISOString().slice(0, 10).replace(/-/g, "")}`;
  }
  const q = new URLSearchParams({ action: "TEMPLATE", text: o.title, dates, ...(o.place ? { location: o.place } : {}), ...(o.details ? { details: o.details } : {}) });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
