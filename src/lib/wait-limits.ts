/**
 * How long the server waits for an outside service before giving up (5 Dec 2026).
 * Without a limit, a hung Meta or Resend kept a captain's tap spinning until
 * Vercel cut the whole request off, and many hung requests at once used up the
 * server. Giving up counts as an ordinary failed send (logged, never blocks a save).
 *
 * Giving up doesn't cancel what the other side already did: a message Meta was
 * slow to confirm may still arrive.
 */
export const WAIT_MS = {
  /** Login code: Supabase gives the whole Send SMS hook 5 s, and two database checks run first. */
  whatsappCode: 3_500,
  whatsapp: 10_000,
  email: 10_000,
  /** Passing a browser error report on to Sentry. */
  sentry: 5_000,
  /** The landing page's announcement: shown without it rather than kept waiting. */
  announcement: 3_000,
  /** Our server asking Supabase (28 Dec 2026): a little longer than the database's own 8 s, so its answer comes first. */
  database: 12_000,
  /** Photos and payment screenshots: bigger. */
  files: 30_000,
  /** The login check before every page, and the "newest login wins" check inside it. */
  login: 8_000,
  session: 5_000,
  /** The uptime check's question to the database (Sentry itself gives up after 10 s). */
  health: 5_000,
} as const;

/** `work`, or null when it takes longer than `ms` (or fails). The work itself isn't stopped. */
export async function within<T>(work: PromiseLike<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([Promise.resolve(work), new Promise<null>((r) => { timer = setTimeout(() => r(null), ms); })]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** True when a fetch stopped because its time limit ran out (or it was cancelled). */
export function isTimeout(e: unknown): boolean {
  const name = typeof e === "object" && e !== null && "name" in e ? (e as { name?: unknown }).name : undefined;
  return name === "TimeoutError" || name === "AbortError";
}
