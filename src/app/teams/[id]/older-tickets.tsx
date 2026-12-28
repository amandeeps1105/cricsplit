"use server";

import { canManage, collectorOf, getMatchProgress, getMatchTotals, getMe, getMyMatchIds, getMySharesByMatch, getTeam, getTeamMatches } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { doneTickets, groupMatches, type Pile } from "./MatchList";

const MORE = 24;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** The next older tickets of a pile, after this match (28 Dec 2026). Read with the player's own login: the database decides what he sees. */
export async function olderTickets(teamId: string, pile: Pile, after: string): Promise<{ tickets: React.ReactNode[]; last: string | null }> {
  const none = { tickets: [], last: null };
  if (!UUID.test(teamId) || !UUID.test(after) || (pile !== "done" && pile !== "archived")) return none;
  const supabase = await createClient();
  const [team, me, all, progress] = await Promise.all([getTeam(supabase, teamId), getMe(supabase), getTeamMatches(supabase, teamId), getMatchProgress(supabase, teamId)]);
  if (!team) return none;
  const manager = canManage(team, me);
  const played = manager || !me ? null : await getMyMatchIds(supabase, me, teamId);
  const list = groupMatches(played ? all.filter((m) => played.has(m.id)) : all, manager, progress)[pile];
  const from = list.findIndex((m) => m.id === after) + 1;
  const next = from > 0 ? list.slice(from, from + MORE) : [];
  if (next.length === 0) return none;
  const ids = next.map((m) => m.id);
  const [totals, mine, { data: member }] = await Promise.all([
    getMatchTotals(supabase, ids),
    me ? getMySharesByMatch(supabase, me, ids) : Promise.resolve(new Map()),
    me ? supabase.from("team_members").select("player_id").eq("team_id", teamId).eq("player_id", me).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return { tickets: doneTickets(next, totals, mine, !!me && collectorOf(team) === me, !!member), last: next[next.length - 1].id };
}
