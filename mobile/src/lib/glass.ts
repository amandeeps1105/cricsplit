import { useSyncExternalStore } from "react";
import type { ComponentRef } from "react";
import type { View } from "react-native";

/**
 * Real blur behind the tab bar on Android (owner, 17 Dec 2026): Android can only blur a view marked as a blur
 * target, so each screen wraps its content in one (`GlassTarget` in PavilionScreen) and, when it comes into view,
 * tells the bar here which one to blur. iPhone blurs whatever is behind by itself and ignores this.
 */
export type GlassRef = React.RefObject<ComponentRef<typeof View> | null>;
type Target = GlassRef;
let current: Target | null = null;
const listeners = new Set<() => void>();

export function setGlassTarget(t: Target | null) {
  if (current === t) return;
  current = t;
  listeners.forEach((l) => l());
}

/** A screen went out of view: stop blurring it (unless another screen already took over). */
export function clearGlassTarget(t: Target) {
  if (current === t) setGlassTarget(null);
}

export function useGlassTarget() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => current);
}
