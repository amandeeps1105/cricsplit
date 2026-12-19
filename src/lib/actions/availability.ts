"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fromIstInput } from "@shared/availability";
import { friendly, type ActionResult } from "./result";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Captain: ask who's playing, or change what was asked (`question`). */
export async function saveAvailability(_: ActionResult, form: FormData): Promise<ActionResult> {
  const date = str(form, "date"), time = str(form, "time"), needed = str(form, "needed");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Pick the match date." };
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(time)) return { error: "Pick the start time." };
  if (!/^\d{1,2}$/.test(needed)) return { error: "Players needed must be between 2 and 30." };
  // Not touched: the saved moment goes back exactly, so a reply-by time that has passed can stay.
  const was = str(form, "replyWas"), typed = str(form, "replyBy");
  const replyBy = was && typed === str(form, "replyWasInput") ? was : fromIstInput(typed);
  if (!replyBy) return { error: "Pick when players should reply by." };
  const details = { p_opponent: str(form, "opponent"), p_venue: str(form, "venue"), p_match_date: date, p_start_time: time,
    p_needed: Number(needed), p_reply_by: replyBy };
  const supabase = await createClient();
  const question = str(form, "question");
  const { data, error } = question
    ? await supabase.rpc("change_availability", { p_question: question, ...details })
    : await supabase.rpc("ask_availability", { p_team: str(form, "team"), ...details });
  if (error) return { error: friendly(error) };
  const id = question || String(data);
  revalidatePath(`/playing/${id}`, "layout");
  redirect(`/playing/${id}`);
}

/** Captain: the match isn't happening. The team gets a bell. */
export async function cancelAvailability(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_availability", { p_question: str(form, "question") });
  return error ? { error: friendly(error) } : { ok: true };
}

/** In, Out or Maybe: for himself, or (captain) for `player`. */
export async function answerAvailability(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("answer_availability", {
    p_question: str(form, "question"), p_answer: str(form, "answer"), p_player: str(form, "player") || null });
  return error ? { error: friendly(error) } : { ok: true };
}
