/**
 * Where tapping a bell item goes. The database gives a website path (e.g.
 * "/teams/<id>/pay"); screens that are already in the app open there, the rest
 * open on the website until their slice comes to the app.
 */
export type BellTarget = { app: string } | { web: string };

const UUID = "[0-9a-f-]{36}";

export function bellTarget(link: string | null | undefined): BellTarget {
  // Same safety rule as the website: a path inside CricSplit only.
  const path = typeof link === "string" && /^\/[A-Za-z0-9/_-]*$/.test(link) && !link.startsWith("//") ? link : "/notifications";
  if (path === "/dashboard" || path === "/") return { app: "/home" };
  if (path === "/notifications") return { app: "/notifications" };
  if (path === "/profile") return { app: "/profile" };
  if (path === "/teams") return { app: "/teams" };
  let m = new RegExp(`^/teams/(${UUID})$`, "i").exec(path);
  if (m) return { app: `/team/${m[1]}` };
  m = new RegExp(`^/teams/(${UUID})/players$`, "i").exec(path);
  if (m) return { app: `/team/${m[1]}/squad` };
  m = new RegExp(`^/matches/(${UUID})$`, "i").exec(path);
  if (m) return { app: `/match/${m[1]}` };
  m = new RegExp(`^/teams/(${UUID})/matches/new$`, "i").exec(path);
  if (m) return { app: `/team/${m[1]}/match/new` };
  if (path === "/new") return { app: "/new" };
  if (path === "/payments") return { app: "/payments" };
  if (path === "/help") return { app: "/help" };
  if (path === "/admin") return { app: "/admin" };
  if (path === "/profile/number") return { app: "/account/number" };
  if (path === "/profile/delete") return { app: "/account/delete" };
  if (path === "/profile/reports") return { app: "/account/reports" };
  m = new RegExp(`^/teams/(${UUID})/(pay|payments)$`, "i").exec(path);
  if (m) return { app: `/team/${m[1]}/${m[2].toLowerCase()}` };
  return { web: path };
}

/** The bell's count: "9+" once there are more than nine. */
export const badgeText = (n: number) => (n > 9 ? "9+" : String(n));
