import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

/**
 * When the opening animation plays (owner's decision, 24 Nov 2026): the first time the app
 * is opened, and whenever it's opened again after 10 minutes or more away (closed or in the
 * background). Back within 10 minutes: no animation.
 */
export const AWAY_MS = 10 * 60_000;
const LAST_SEEN = "cs-last-active";   // when the app was last on screen
const EVER = "cs-splash-shown";       // the full-length animation has played on this phone

export type SplashPlan = { play: false } | { play: true; full: boolean };

/** Pure, for tests: what to do given when the app was last on screen and whether it ever played. */
export function planSplash(lastSeen: number | null, ever: boolean, now: number): SplashPlan {
  if (lastSeen !== null && now - lastSeen < AWAY_MS) return { play: false };
  return { play: true, full: !ever };
}

export async function decideAtLaunch(now = Date.now()): Promise<SplashPlan> {
  try {
    const [[, last], [, ever]] = await AsyncStorage.multiGet([LAST_SEEN, EVER]);
    return planSplash(last ? Number(last) : null, ever === "1", now);
  } catch {
    return { play: true, full: false };
  }
}

export function noteSeen(now = Date.now()) {
  AsyncStorage.setItem(LAST_SEEN, String(now)).catch(() => {});
}
export function noteFullPlayed() {
  AsyncStorage.setItem(EVER, "1").catch(() => {});
}

// Whether the launch screen may be taken down yet: not while we're still deciding
// (otherwise the app would flash before the animation covers it).
type State = "deciding" | "playing" | "done";
let state: State = "deciding";
const listeners = new Set<() => void>();
export function setSplashState(s: State) {
  state = s;
  listeners.forEach((l) => l());
}
export function useSplashState() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
}
