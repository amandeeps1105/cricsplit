import { useSyncExternalStore } from "react";

/**
 * When the opening animation plays (owner's decision, 24 Nov 2026): every time the app starts
 * fresh (first open after installing, after it was closed or killed, after the phone restarts),
 * and when it comes back from the background after 10 minutes or more. Back within 10 minutes:
 * nothing, the app is just where you left it.
 */
export const AWAY_MS = 10 * 60_000;

/** Coming back from the background: play again after 10 minutes or more away. */
export function replayOnReturn(awayAt: number | null, now: number) {
  return awayAt !== null && now - awayAt >= AWAY_MS;
}

// Whether the launch frame may be taken down yet: not before the animation has drawn the same
// picture over it (otherwise the app would flash between the two).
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
