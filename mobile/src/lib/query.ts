import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { focusManager, QueryClient, type QueryKey } from "@tanstack/react-query";
import type { PersistQueryClientOptions } from "@tanstack/react-query-persist-client";
import { AppState, Platform } from "react-native";
import { CONFIG } from "./config";
import { watchConnection } from "./net";

const WEEK = 7 * 24 * 60 * 60_000;

/**
 * Screen data (TanStack Query). Each screen's data is refreshed when the app comes
 * back to the front, on pull-to-refresh, and after a change that affects it.
 * The main screens' last data is also kept on the phone (below), so they open at once
 * with what you saw last time and refresh quietly.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, gcTime: WEEK, retry: 1, refetchOnWindowFocus: true },
    mutations: { retry: 0 },
  },
});

/**
 * Kept on the phone (the app's private storage), cleared on log out. Never kept: anything
 * with another player's real UPI ID (Pay, a team's Payments), the admin pages, and the
 * account-safety screens. Numbers and UPI IDs in the rest are masked, as on screen.
 */
export const PERSISTED = new Set(["home", "teams", "team", "squad", "match", "paymentsTab", "profile", "bell", "notifications",
  "access", "managesTeam", "chooser", "emailVerify"]);

// Screens use Map and Set; JSON alone would turn them into {}.
const replacer = (_k: string, v: unknown) =>
  v instanceof Map ? { __map: [...v] } : v instanceof Set ? { __set: [...v] } : v;
const reviver = (_k: string, v: unknown) => {
  if (v && typeof v === "object") {
    if ("__map" in v) return new Map((v as { __map: [unknown, unknown][] }).__map);
    if ("__set" in v) return new Set((v as { __set: unknown[] }).__set);
  }
  return v;
};
export const serialize = (x: unknown) => JSON.stringify(x, replacer);
export const deserialize = (s: string) => JSON.parse(s, reviver);

export const persistOptions: Omit<PersistQueryClientOptions, "queryClient"> = {
  persister: createAsyncStoragePersister({ storage: AsyncStorage, key: "cricsplit-screens", serialize, deserialize, throttleTime: 1000 }),
  maxAge: WEEK,
  // A new app version starts fresh (the shape of a screen's data may have changed).
  buster: CONFIG.version,
  dehydrateOptions: {
    shouldDehydrateQuery: (q) => q.state.status === "success" && PERSISTED.has(String(q.queryKey[0])),
  },
};

// "Window focus" on a phone = the app coming back to the foreground; online = the phone has internet (4o).
if (Platform.OS !== "web") {
  watchConnection();
  focusManager.setEventListener((handleFocus) => {
    const sub = AppState.addEventListener("change", (state) => handleFocus(state === "active"));
    return () => sub.remove();
  });
}

/** The query keys, so a change can refresh exactly the screens it affects. */
export const keys = {
  home: ["home"] as const,
  teams: ["teams"] as const,
  team: (id: string) => ["team", id] as const,
  squad: (id: string) => ["squad", id] as const,
  profile: ["profile"] as const,
  emailVerify: ["emailVerify"] as const,
  bell: ["bell"] as const,
  notifications: ["notifications"] as const,
  activity: ["activity"] as const,
  access: ["access"] as const,
  managesTeam: ["managesTeam"] as const,
  newMatch: (teamId: string, how?: string) => (how ? ["newMatch", teamId, how] as const : ["newMatch", teamId] as const),
  chooser: ["chooser"] as const,
  match: (id: string) => ["match", id] as const,
  paymentsTab: ["paymentsTab"] as const,
  pay: (teamId: string) => ["pay", teamId] as const,
  teamPayments: (teamId: string) => ["teamPayments", teamId] as const,
};

/** What each app screen shows, by its path: the data a tapped notification is about. */
export function screenKey(path: string): QueryKey | null {
  const [, area, id, sub] = path.split("/");
  if (area === "team" && id && id !== "new") {
    if (!sub) return keys.team(id);
    return ({ pay: keys.pay(id), payments: keys.teamPayments(id), squad: keys.squad(id) } as Record<string, QueryKey>)[sub] ?? null;
  }
  if (area === "match" && id) return keys.match(id);
  if (area === "playing" && id) return ["playing", id];
  return ({ home: keys.home, teams: keys.teams, payments: keys.paymentsTab, profile: keys.profile, notifications: keys.notifications,
    activity: keys.activity } as Record<string, QueryKey>)[area] ?? null;
}

/**
 * Before a notification opens its screen (owner, 30 Dec 2026: the payment only appeared after a refresh). Something has just
 * changed, so nothing kept on the phone counts as fresh any more, however new: open screens load again now, the others when they're next
 * opened. The notification's own screen forgets what it had, so it opens with the loading outline and then the news, never the old list.
 */
export function freshFor(path: string) {
  const key = screenKey(path);
  if (key) queryClient.removeQueries({ queryKey: key, type: "inactive" });
  void queryClient.invalidateQueries();
}

/** After a match changed: the match, its team (and Home, the lists). */
export function refreshMatch(matchId: string, teamId: string) {
  return Promise.all([queryClient.invalidateQueries({ queryKey: keys.match(matchId) }), refreshTeam(teamId)]);
}

/**
 * After something changed in a team: that team, its squad, the lists and Home.
 * `wait` says what the caller waits for (speed, 4 Dec 2026): "all" (the default), only the
 * screen in front of the player (its query key; the rest refresh behind it), or "none" when
 * the screen already shows the result itself. Waiting for every open screen made saves feel slow.
 */
export function refreshTeam(teamId: string, wait: "all" | "none" | QueryKey = "all"): Promise<unknown> {
  const all = [
    keys.team(teamId), keys.squad(teamId), keys.teams, keys.home, keys.pay(teamId), keys.teamPayments(teamId),
    keys.paymentsTab, ["match"], keys.managesTeam, keys.chooser,
  ] as QueryKey[];
  const jobs = all.map((k) => queryClient.invalidateQueries({ queryKey: k }));
  if (wait === "all") return Promise.all(jobs);
  jobs.forEach((j) => j.catch(() => {}));
  if (wait === "none") return Promise.resolve();
  return queryClient.refetchQueries({ queryKey: wait, exact: true, type: "active" }, { cancelRefetch: false });
}
