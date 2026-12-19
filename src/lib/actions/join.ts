"use server";

import { createClient } from "@/lib/supabase/server";
import { friendly, type ActionResult } from "./result";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Captain: make the team's join link (or keep the one that's live). */
export async function shareJoinLink(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("share_join_link", { p_team: str(form, "team") });
  return error ? { error: friendly(error) } : { ok: true };
}

/** Captain: the link stops working now. Requests already sent stay. */
export async function stopJoinLink(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("stop_join_link", { p_team: str(form, "team") });
  return error ? { error: friendly(error) } : { ok: true };
}

/** Player: ask to join the team behind a link. */
export async function askToJoin(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ask_to_join", { p_token: str(form, "code") });
  return error ? { error: friendly(error) } : { ok: true };
}

/** Captain: let someone in, or not. */
export async function answerJoinRequest(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("answer_join_request", { p_request: str(form, "request"), p_approve: str(form, "answer") === "approve" });
  if (error) return { error: friendly(error) };
  if (data === false) return { gone: "That request was already answered." };
  return { ok: true };
}
