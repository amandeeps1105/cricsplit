import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Info =
  | { found: false }
  | { found: true; team_name: string; logo_url: string | null; state: "open" | "pending" | "member" | "declined"; team_id?: string; again_at?: string };

/** What a join link shows: the team's name and logo, and how this person stands with it. */
export async function joinInfo(code: string): Promise<Info> {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(code)) return { found: false };
  const { data, error } = await (await createClient()).rpc("join_link_info", { p_token: code });
  // Couldn't ask the database: an error page with "try again", not "this link is dead".
  if (error) throw new Error("Could not check the join link");
  return (data ?? { found: false }) as Info;
}
