import { router } from "expo-router";
import {
  loadHome, loadMatch, loadPaymentsTab, loadProfile, loadSquad, loadTeam, loadTeamPayments, loadTeams, loadPay, loadNotifications,
} from "./data";
import { keys, queryClient } from "./query";
import { noteTap } from "./speed";

/**
 * Start a screen's reads the moment it's asked for (the tap), so they run while the
 * screen slides in instead of after it. Only for screens with their own query.
 * Data fresh enough (staleTime) isn't asked for again.
 */
export function prefetchHref(href: unknown) {
  const path = typeof href === "string" ? href.split("?")[0] : null;
  if (!path) return;
  const p = path.split("/").filter(Boolean);
  const pre = (queryKey: readonly unknown[], queryFn: () => Promise<unknown>) => {
    queryClient.prefetchQuery({ queryKey, queryFn }).catch(() => {});
  };
  if (p[0] === "team" && p[1] && p[1] !== "new") {
    const id = p[1];
    if (p.length === 2) pre(keys.team(id), () => loadTeam(id));
    else if (p[2] === "squad") pre(keys.squad(id), () => loadSquad(id));
    else if (p[2] === "pay") pre(keys.pay(id), () => loadPay(id));
    else if (p[2] === "payments") pre(keys.teamPayments(id), () => loadTeamPayments(id));
  } else if (p[0] === "match" && p[1] && p.length === 2) {
    const id = p[1];
    pre(keys.match(id), () => loadMatch(id));
  } else if (p[0] === "notifications") {
    pre(keys.notifications, loadNotifications);
  }
}

/** The four tabs, read ahead once you're in, so switching tabs is instant. */
export function preloadTabs() {
  for (const [queryKey, queryFn] of [[keys.home, loadHome], [keys.teams, loadTeams], [keys.paymentsTab, loadPaymentsTab], [keys.profile, loadProfile]] as const) {
    queryClient.prefetchQuery({ queryKey, queryFn: queryFn as () => Promise<unknown> }).catch(() => {});
  }
}

let wired = false;
/**
 * Every router.push / navigate in the app starts the next screen's reads at the tap.
 * Done once here rather than at each of the many call sites.
 */
export function wirePrefetch() {
  if (wired) return;
  wired = true;
  for (const name of ["push", "navigate"] as const) {
    const original = router[name] as (...a: unknown[]) => unknown;
    (router as unknown as Record<string, unknown>)[name] = (href: unknown, ...rest: unknown[]) => {
      try { noteTap(); prefetchHref(href); } catch { /* never block the tap */ }
      return original(href, ...rest);
    };
  }
}
