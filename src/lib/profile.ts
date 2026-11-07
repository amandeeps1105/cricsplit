import type { SupabaseClient } from "@supabase/supabase-js";

export interface MyProfile {
  id: string;
  full_name: string;
  phone: string | null;
  upi_id: string | null;
  verified_at: string | null;
  history_consent_at: string | null;
  pay_score: number | null;
  pay_tier: "excellent" | "good" | "fair" | "poor" | null;
  dues_count: number;
  on_time_pct: number | null;
  avg_days_to_pay: number | null;
  deletion_requested_at: string | null;
}

const COLUMNS =
  "id, full_name, phone, upi_id, verified_at, history_consent_at, pay_score, pay_tier, dues_count, on_time_pct, avg_days_to_pay, deletion_requested_at";

/** The signed-in player's own profile, or null if the login isn't linked to one yet. */
export async function getMyProfile(supabase: SupabaseClient): Promise<MyProfile | null> {
  const { data: id, error } = await supabase.rpc("me");
  if (error || !id) return null;
  const { data } = await supabase.from("profiles").select(COLUMNS).eq("id", id).single();
  return (data as MyProfile | null) ?? null;
}

export const UPI_PATTERN = /^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$/;
