import * as Haptics from "expo-haptics";

/**
 * A light tick when a button is pressed, so the player feels the tap landed even before the
 * screen changes (speed, 4 Dec 2026). Phones with vibration off, or without it, simply skip it.
 */
export function tap() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** Wraps a press handler with the tick. */
export function withTap<A extends unknown[]>(fn: (...a: A) => void) {
  return (...a: A) => { tap(); fn(...a); };
}

/**
 * The vibration "language" (owner, 29 Dec 2026), used sparingly so it feels solid, never buzzy:
 * - `tick`: a choice changed (tabs, chips, switches, the pill in the bottom bar).
 * - `tap`: a button pressed (above).
 * - `thunk`: a slide reached its end (Slide to Share Dues, slide to submit).
 * - `success`: something important was saved (payment sent, approved, recorded, dues shared).
 * - `warning`: a refusal or "Not received".
 */
export function tick() {
  Haptics.selectionAsync().catch(() => {});
}
export function thunk() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
}
export function success() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
export function warning() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
}
