"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./result";
import { afterLogin as afterLoginFor, checkEmailCode, logOutEverywhere as logOutEverywhereFor, sendEmailCode } from "@/lib/server/sessions";

/** Right after logging in: sends the "new login" email now. Never fails the login. */
export async function afterLogin(): Promise<void> {
  try {
    await afterLoginFor(await createClient());
  } catch {
    /* the daily run sends it */
  }
}

/** Emails a 6-digit code to the account's own email (number unused 6 months, or the admin). */
export async function sendMyEmailCode(): Promise<ActionResult> {
  return sendEmailCode(await createClient());
}

export async function checkMyEmailCode(code: string): Promise<ActionResult> {
  return checkEmailCode(await createClient(), code.replace(/\D/g, ""));
}

/** Ends every other login of this account (the app and other browsers); this browser stays logged in. */
export async function logOutEverywhere(): Promise<ActionResult> {
  const result = await logOutEverywhereFor(await createClient());
  if (result.error) return result;
  revalidatePath("/profile/logins");
  return { ok: true };
}
