import type { SupabaseClient } from "@supabase/supabase-js";
import type { Grade } from "@/lib/money/payScore";

export { PLAYER_TYPES, PLAYER_TYPE_LABEL, playerTypesLabel, UPI_PATTERN, type PlayerType } from "@shared/profile";
import type { PlayerType } from "@shared/profile";
import { mustAnswer } from "@/lib/server/answered";

export interface MyProfile {
  id: string;
  full_name: string;
  /** Your own number (only ever loaded for yourself). */
  phone: string | null;
  /** Your own real UPI ID, decrypted for you (null if none). */
  upi_full: string | null;
  /** Masked UPI ID, as everyone else sees it. */
  upi_id: string | null;
  verified_at: string | null;
  history_consent_at: string | null;
  avatar_url: string | null;
  player_types: PlayerType[];
  pay_grade: Grade | null;
  dues_count: number;
  on_time_pct: number | null;
  avg_days_to_pay: number | null;
  deletion_requested_at: string | null;
}

const COLUMNS =
  "id, full_name, upi_id, verified_at, history_consent_at, avatar_url, player_types, pay_grade, dues_count, on_time_pct, avg_days_to_pay, deletion_requested_at";

/** The signed-in player's own profile, or null if the login isn't linked to one yet. */
export async function getMyProfile(supabase: SupabaseClient): Promise<MyProfile | null> {
  const { data: id, error } = await supabase.rpc("me");
  if (error || !id) { mustAnswer(); return null; }
  const [{ data }, { data: mine }] = await Promise.all([
    supabase.from("profiles").select(COLUMNS).eq("id", id).single(),
    supabase.rpc("my_private_details"),
  ]);
  if (!data) { mustAnswer(); return null; }
  const own = ((mine ?? []) as { phone: string | null; upi_id: string | null }[])[0];
  return { ...(data as Omit<MyProfile, "phone" | "upi_full">), phone: own?.phone ?? null, upi_full: own?.upi_id ?? null };
}

