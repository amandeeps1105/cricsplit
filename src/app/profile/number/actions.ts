"use server";

import { createClient } from "@/lib/supabase/server";
import { friendly, type ActionResult } from "@/lib/actions/result";
import * as server from "@/lib/server/account";

/** Step 1 of a number change: see src/lib/server/account.ts (shared with the app). */
export async function requestNumberChange(_: ActionResult, form: FormData): Promise<ActionResult> {
  return server.requestNumberChange(await createClient(), String(form.get("phone") ?? ""));
}

export async function cancelNumberChange(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_number_change");
  if (error) return { error: friendly(error) };
  return { ok: true };
}

/** After the code to the new number was entered: send the notices now (the database queued them). */
export async function numberChanged(): Promise<void> {
  await server.numberChanged(await createClient());
}
