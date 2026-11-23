/**
 * Where a bell item may send someone: a path inside CricSplit only. Links come from
 * the database (built there, never typed by people), but this keeps a bad one from
 * becoming an open redirect.
 */
export function safeNotificationLink(link: string | null | undefined): string {
  return typeof link === "string" && /^\/[A-Za-z0-9/_-]*$/.test(link) && !link.startsWith("//") ? link : "/notifications";
}

/** The bell's count: "9+" once there are more than nine. */
export const badgeText = (n: number) => (n > 9 ? "9+" : String(n));
