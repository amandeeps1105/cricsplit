/** App versions like "1.10.2" (same rule as the database's app_config). */
export const VERSION_PATTERN = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

/** -1, 0 or 1. Compares numbers, so 1.10.0 is newer than 1.9.0. Anything malformed counts as 0.0.0. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => (VERSION_PATTERN.test(v) ? v.split(".").map(Number) : [0, 0, 0]);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

/** Must this app update before it can be used? A malformed version always must. */
export function updateRequired(appVersion: string, minSupported: string | null | undefined): boolean {
  if (!VERSION_PATTERN.test(appVersion)) return true;
  return !!minSupported && compareVersions(appVersion, minSupported) < 0;
}
