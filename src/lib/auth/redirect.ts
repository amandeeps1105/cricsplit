/**
 * Only allow redirects to our own pages after login, never to another site
 * (stops "open redirect" phishing links like /login?next=https://evil.com).
 */
export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (next.startsWith("/login") || next.startsWith("/auth/")) return fallback;
  return next;
}
