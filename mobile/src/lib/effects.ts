import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

/**
 * "Reduce effects" (Profile → Appearance; owner, 17 Dec 2026): no frosted blur behind the bars, a plain tint instead.
 * For phones where the blur makes scrolling less smooth. Saved on this phone.
 */
const KEY = "cs-reduce-effects";
let reduced = false;
const listeners = new Set<() => void>();
AsyncStorage.getItem(KEY).then((v) => { if (v === "1") setReduced(true, false); }).catch(() => {});

export function setReduced(on: boolean, save = true) {
  if (reduced !== on) {
    reduced = on;
    listeners.forEach((l) => l());
  }
  if (save) void (on ? AsyncStorage.setItem(KEY, "1") : AsyncStorage.removeItem(KEY)).catch(() => {});
}

export function useReducedEffects() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => reduced);
}
