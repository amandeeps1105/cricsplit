"use server";

import { cookies } from "next/headers";
import { WAS_LOGGED_IN } from "@/lib/auth/ended";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { friendly, type ActionResult } from "@/lib/actions/result";
import { storagePath } from "@/lib/storage-path";
import { getMyProfile } from "@/lib/profile";

/**
 * Delete my account. The photo goes first (while the login still exists to
 * authorise it). Then the database erases everything at once, or records the
 * request and finishes it once nothing is owed.
 */
export async function deleteMyAccount(_: ActionResult, form: FormData): Promise<ActionResult> {
  if (form.get("confirm") !== "yes") return { error: "Tick the box to confirm." };
  const supabase = await createClient();
  // Checked again by the database; asked first so nothing (like the photo) goes before it.
  const { data: fresh } = await supabase.rpc("recently_signed_in");
  if (!fresh) return { error: "Confirm it's you first: we'll send a code on WhatsApp. (The confirmation lasts 10 minutes.)" };

  const me = await getMyProfile(supabase);
  if (!me) redirect("/login");
  const photo = storagePath(me?.avatar_url ?? null, "avatars");
  if (photo) {
    await supabase.storage.from("avatars").remove([photo]);
    await supabase.rpc("set_my_avatar", { p_avatar_url: null });
  }

  const { data, error } = await supabase.rpc("request_account_deletion");
  if (error) return { error: friendly(error) };
  if (data === "deleted") {
    // The login no longer exists; clear this device's session too.
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    (await cookies()).delete(WAS_LOGGED_IN);
    redirect("/login?deleted=1");
  }
  return { ok: true };
}

export async function cancelDeletion(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_account_deletion");
  if (error) return { error: friendly(error) };
  return { ok: true };
}
