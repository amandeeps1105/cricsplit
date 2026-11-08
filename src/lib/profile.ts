import type { SupabaseClient } from "@supabase/supabase-js";
import type { Grade } from "@/lib/money/payScore";

/** Stored values; "batsman" is shown as "Batter". */
export type PlayerType = "batsman" | "bowler" | "all_rounder" | "wicket_keeper";

export const PLAYER_TYPES: { value: PlayerType; label: string }[] = [
  { value: "batsman", label: "Batter" },
  { value: "bowler", label: "Bowler" },
  { value: "all_rounder", label: "All-rounder" },
  { value: "wicket_keeper", label: "Wicket-keeper" },
];

export const PLAYER_TYPE_LABEL: Record<PlayerType, string> = Object.fromEntries(
  PLAYER_TYPES.map((t) => [t.value, t.label]),
) as Record<PlayerType, string>;

/** ["bowler", "batsman"] -> "Batter, Bowler" (in a fixed order). */
export function playerTypesLabel(types: readonly string[] | null | undefined) {
  if (!types?.length) return "";
  return PLAYER_TYPES.filter((t) => types.includes(t.value)).map((t) => t.label).join(", ");
}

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
  if (error || !id) return null;
  const [{ data }, { data: mine }] = await Promise.all([
    supabase.from("profiles").select(COLUMNS).eq("id", id).single(),
    supabase.rpc("my_private_details"),
  ]);
  if (!data) return null;
  const own = ((mine ?? []) as { phone: string | null; upi_id: string | null }[])[0];
  return { ...(data as Omit<MyProfile, "phone" | "upi_full">), phone: own?.phone ?? null, upi_full: own?.upi_id ?? null };
}

export const UPI_PATTERN = /^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$/;
