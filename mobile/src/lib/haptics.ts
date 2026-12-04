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
