/** Database errors are written for people (see the migrations); fall back to a generic message. */
export function friendly(error: { message?: string; code?: string } | null): string {
  const m = error?.message ?? "";
  if (!m || /violates|syntax|relation|column|function .* does not exist|JWT/i.test(m)) {
    return "Something went wrong. Please try again.";
  }
  return m.charAt(0).toUpperCase() + m.slice(1).replace(/\.?$/, ".");
}

/** Shown when a save can't reach CricSplit (no signal). Nothing was saved (security round, group 4). */
export const OFFLINE = "You're offline, so this wasn't saved. Check your internet and try again.";

/** A request that never reached the server: no signal, or the connection dropped mid-save. */
export function isNetworkError(error: { message?: string } | null | undefined): boolean {
  return /network request failed|failed to fetch|fetch failed|load failed|network ?error|timed? ?out|aborted/i.test(error?.message ?? "");
}
