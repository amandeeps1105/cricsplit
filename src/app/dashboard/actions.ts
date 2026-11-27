"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { WAS_LOGGED_IN } from "@/lib/auth/ended";

/** Logs out this browser only (the app and other logins stay; Profile, Your logins ends them all). */
export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  (await cookies()).delete(WAS_LOGGED_IN);
  redirect("/login");
}
