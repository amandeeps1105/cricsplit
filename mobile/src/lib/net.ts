import NetInfo from "@react-native-community/netinfo";
import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { isNetworkError } from "@shared/errors";

/**
 * Offline (4o, owner 7 Dec 2026): with no internet a refresh used to "succeed" with empty lists, because each loader
 * turned a failed request into `data ?? []`. Now:
 * - every request goes through `trackedFetch`, which counts requests that never reached CricSplit;
 * - `offlineSafe` makes a loader fail when one of its requests didn't get through, so React Query keeps the last data;
 * - NetInfo tells React Query when the phone is offline (it waits) and back online (it refreshes by itself);
 * - `useOffline()` drives the "You're offline" banner and the full-screen message.
 */

export const OFFLINE_LOAD = "You're offline. Connect to the internet and pull down to try again.";

/** A loader that couldn't reach CricSplit. */
export class OfflineError extends Error {
  constructor() {
    super(OFFLINE_LOAD);
    this.name = "OfflineError";
  }
}

let failures = 0;
// The last screen load couldn't reach CricSplit (NetInfo can say "online" on Wi-Fi with no internet).
let lastLoadOffline = false;
const listeners = new Set<() => void>();
function setLastLoadOffline(v: boolean) {
  if (lastLoadOffline === v) return;
  lastLoadOffline = v;
  listeners.forEach((l) => l());
}

/** How long the app waits for an answer (28 Dec 2026): 20 s, and 60 s for a photo or screenshot going up on a slow connection. */
export const WAIT = { call: 20_000, file: 60_000 } as const;

/** fetch that gives up instead of waiting for ever. Giving up reads as "aborted", which `isNetworkError` knows. */
export async function timedFetch(input: RequestInfo | URL, init: RequestInit = {}, ms: number = WAIT.call): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  const outer = init.signal;
  const pass = () => stop.abort();
  if (outer?.aborted) stop.abort();
  outer?.addEventListener("abort", pass);
  try {
    return await fetch(input, { ...init, signal: stop.signal });
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", pass);
  }
}

/** fetch for the Supabase client: counts requests that never reached the server, then fails as before. */
export const trackedFetch: typeof fetch = async (input, init) => {
  try {
    const url = input instanceof Request ? input.url : String(input);
    return await timedFetch(input, init ?? undefined, url.includes("/storage/v1/") ? WAIT.file : WAIT.call);
  } catch (e) {
    if (isNetworkError(e as { message?: string })) failures += 1;
    throw e;
  }
};

/** Wraps a loader: if any request during it didn't get through, it fails with OfflineError instead of returning gaps. */
export function offlineSafe<A extends unknown[], R>(load: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return async (...args: A) => {
    const before = failures;
    let out: R;
    try {
      out = await load(...args);
    } catch (e) {
      if (failures > before || isNetworkError(e as { message?: string })) {
        setLastLoadOffline(true);
        throw new OfflineError();
      }
      throw e;
    }
    if (failures > before) {
      setLastLoadOffline(true);
      throw new OfflineError();
    }
    setLastLoadOffline(false);
    return out;
  };
}

/** Tell React Query about the connection: it pauses while offline and refreshes when the internet is back. */
export function watchConnection() {
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((s) => {
      const online = !!s.isConnected && s.isInternetReachable !== false;
      if (online) setLastLoadOffline(false);
      setOnline(online);
    }));
}

const subscribeAll = (cb: () => void) => {
  listeners.add(cb);
  const off = onlineManager.subscribe(cb);
  return () => { listeners.delete(cb); off(); };
};

/** True while the phone is offline, or the last screen load couldn't reach CricSplit. */
export function useOffline() {
  return useSyncExternalStore(subscribeAll, () => !onlineManager.isOnline() || lastLoadOffline);
}

/** For tests. */
export function resetNet() {
  failures = 0;
  setLastLoadOffline(false);
}
