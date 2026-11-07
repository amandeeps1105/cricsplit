"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { UPI_PATTERN } from "@/lib/profile";

export interface WelcomeState {
  error?: string;
}

export async function completeProfile(_prev: WelcomeState, form: FormData): Promise<WelcomeState> {
  const name = String(form.get("full_name") ?? "").trim();
  const upi = String(form.get("upi_id") ?? "").trim();
  const consent = form.get("consent") === "on";

  if (name.length < 1 || name.length > 80) return { error: "Enter your name (up to 80 characters)." };
  if (upi && !UPI_PATTERN.test(upi)) return { error: "That UPI ID doesn't look right. It should look like name@okaxis." };
  if (!consent) return { error: "Please tick the box to continue." };

  const supabase = await createClient();
  const { error: e1 } = await supabase.rpc("update_my_profile", { p_full_name: name, p_upi_id: upi, p_avatar_url: null });
  if (e1) return { error: "We couldn't save your details. Please try again." };
  const { error: e2 } = await supabase.rpc("accept_history_visibility");
  if (e2) return { error: "We couldn't save your details. Please try again." };

  redirect("/dashboard");
}
