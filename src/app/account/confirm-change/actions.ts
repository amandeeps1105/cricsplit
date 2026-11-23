"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** The player pressed Confirm on the email link's page (opening the link alone confirms nothing). */
export async function confirmChange(form: FormData) {
  const token = String(form.get("t") ?? "");
  const supabase = await createClient();
  const { data } = await supabase.rpc("confirm_contact_change", { p_token: token });
  redirect(`/account/confirm-change?t=${encodeURIComponent(token)}&done=${encodeURIComponent(String(data ?? "invalid"))}`);
}
