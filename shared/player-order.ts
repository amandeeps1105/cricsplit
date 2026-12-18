/**
 * The match's player-list order: A to Z by name, ignoring capitals, then by player id for identical names.
 *
 * Leftover rupees go out in this order (shared/money/split.ts), so the website, the app and the database must sort
 * exactly alike. `localeCompare` can differ between phones and servers; this can't. Keep it identical to
 * `name_key()` and the "order by" in the database (20261218100000_share_leftover_rupees.sql);
 * supabase/tests/split_parity.mjs checks they agree.
 */
export interface Named { id: string; name: string }

/** Only A to Z are lowered: the same everywhere, whatever the language settings. */
export const nameKey = (name: string) => name.replace(/[A-Z]/g, (c) => c.toLowerCase());

export function byPlayerOrder(a: Named, b: Named): number {
  return compareChars(nameKey(a.name), nameKey(b.name)) || compareChars(a.id, b.id);
}

/** Compares whole characters by code, like the database's "C" order (plain `<` differs for emoji). */
function compareChars(a: string, b: string): number {
  const x = Array.from(a), y = Array.from(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
}
