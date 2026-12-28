/** Not a refusal written for people: the person only sees "Something went wrong", so the server logs the reason. */
export const isUnexpected = (message: string) => !message || /violates|syntax|relation|column|function .* does not exist|JWT/i.test(message);

/** Database errors are written for people (see the migrations); fall back to a generic message. */
export function friendly(error: { message?: string; code?: string } | null): string {
  const m = error?.message ?? "";
  if (isNetworkError(error)) return UNSURE;
  if (isUnexpected(m)) return "Something went wrong. Please try again.";
  return m.charAt(0).toUpperCase() + m.slice(1).replace(/\.?$/, ".");
}

/**
 * The connection dropped after the save was sent (28 Dec 2026): it may or may not have been saved, so never say it wasn't.
 * SAFE is for forms that send their own number (costs, recorded payments): trying again can't save them twice.
 */
export const UNSURE = "The connection dropped, so we couldn't confirm this was saved. Check before you try again.";
export const UNSURE_SAFE = "The connection dropped before we could confirm this. Try again: it won't be saved twice.";

/** The save's answer never came back: the connection dropped, or the server took too long (Next's words for that). */
export const answerLost = (e: unknown) =>
  (e instanceof TypeError && /fetch|network|load failed/i.test(e.message))
  || (e instanceof Error && /unexpected response was received/i.test(e.message));

/** Shown when a save can't reach CricSplit (no signal). Nothing was saved (security round, group 4). */
export const OFFLINE = "You're offline, so this wasn't saved. Check your internet and try again.";

/** A request that never reached the server: no signal, or the connection dropped mid-save. */
export function isNetworkError(error: { message?: string } | null | undefined): boolean {
  return /network request failed|failed to fetch|fetch failed|load failed|network ?error|timed? ?out|aborted/i.test(error?.message ?? "");
}
