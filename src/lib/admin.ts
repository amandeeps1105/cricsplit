import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminPlayers, type AdminPlayer } from "@shared/admin";
// Moved to shared/ (the app's Admin screens use the same reads).
export * from "@shared/admin";

/**
 * Admin → Players, "Owes Money" (owner, 24 Dec 2026). The database can't filter by it, so this reads the whole list, 100 at
 * a time, and keeps those who owe. Fine for a few hundred players; with many more, add a filter to admin_players instead.
 */
export async function getPlayersWhoOwe(supabase: SupabaseClient, o: Omit<Parameters<typeof getAdminPlayers>[1], "filter">) {
  const read = (page: number) => getAdminPlayers(supabase, { ...o, filter: "all", page, perPage: 100 });
  const first = await read(1);
  const more = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(first.total / 100) - 1) }, (_, i) => read(i + 2)));
  const owing = new Map<string, AdminPlayer>();
  for (const p of [first, ...more].flatMap((r) => r.rows)) if (p.owes_paise > 0) owing.set(p.player_id, p);
  const rows = [...owing.values()];
  return { rows: rows.slice((o.page - 1) * o.perPage, o.page * o.perPage), total: rows.length };
}
