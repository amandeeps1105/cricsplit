"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { friendly, type ActionResult } from "./result";
import { adminProofLink } from "@/lib/server/payment-proof";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** "Report a problem" (security round 3b). The database checks who may report what, the reasons and the limits. */
export async function raiseReport(_: ActionResult, form: FormData): Promise<ActionResult> {
  const reason = str(form, "reason");
  if (!reason) return { error: "Pick what the problem is." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("raise_report", {
    p_target_kind: str(form, "target"), p_target: str(form, "id"), p_reason: reason, p_note: str(form, "note") || null,
    p_share_proof: form.get("share_proof") === "on",
  });
  if (error) return { error: friendly(error) };
  redirect("/profile/reports?sent=1");
}

export async function withdrawReport(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_report", { p_id: str(form, "id") });
  if (error) return { error: friendly(error) };
  revalidatePath("/profile/reports");
  return { ok: true };
}

/** Admin: Looking into it / Resolved / Dismissed (the note goes to the person who raised it). */
export async function adminSetReport(_: ActionResult, form: FormData): Promise<ActionResult> {
  const status = str(form, "status");
  const note = str(form, "note");
  if (status !== "looking" && note.length < 5) return { error: "Add a short note (at least 5 characters); the player sees it." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_report", { p_id: str(form, "id"), p_status: status, p_note: note || null });
  if (error) return { error: friendly(error) };
  revalidatePath("/admin/reports");
  return { ok: true };
}

/** Admin: open the payment screenshot of a dispute that allowed it (logged; player and captain told). */
export async function adminViewProof(reportId: string): Promise<{ error?: string; url?: string }> {
  return adminProofLink(await createClient(), reportId);
}
