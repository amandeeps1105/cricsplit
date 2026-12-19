"use server";

import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";
import { WELCOME_SAVE_FAILED, welcomeError } from "@shared/welcome";

export interface WelcomeState {
  error?: string;
}

export async function completeProfile(_prev: WelcomeState, form: FormData): Promise<WelcomeState> {
  const name = String(form.get("full_name") ?? "").trim();
  const upi = String(form.get("upi_id") ?? "").trim();
  const consent = form.get("consent") === "on";

  const invalid = welcomeError({ name, upi, consent });
  if (invalid) return { error: invalid };

  const supabase = await createClient();
  const { error: e1 } = await supabase.rpc("update_my_profile", { p_full_name: name, p_upi_id: upi });
  if (e1) return { error: WELCOME_SAVE_FAILED };
  const { error: e2 } = await supabase.rpc("accept_history_visibility");
  if (e2) return { error: WELCOME_SAVE_FAILED };

  redirect(safeNext(String(form.get("next") ?? "")));
}
