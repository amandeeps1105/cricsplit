"use client";

import { useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { ui } from "@/components/ui";
import { saveAvailability } from "@/lib/actions/availability";
import { istInput, suggestedReplyBy } from "@shared/availability";
import { HINTS, LIMITS } from "@shared/text-rules";

export interface AvailabilityValues {
  id: string; opponent: string; venue: string; match_date: string; start_time: string; needed: number; reply_by: string;
}

/** Ask who's playing, or change what was asked (`saved`). All times are Indian time. */
export function AvailabilityForm({ teamId, today, saved }: { teamId: string; today: string; saved?: AvailabilityValues }) {
  const savedReply = saved ? istInput(new Date(saved.reply_by)) : "";
  const [date, setDate] = useState(saved?.match_date ?? "");
  const [time, setTime] = useState(saved?.start_time.slice(0, 5) ?? "07:00");
  // Follows the date and time until the captain picks his own.
  const [reply, setReply] = useState<string | null>(saved ? savedReply : null);
  const replyBy = reply ?? suggestedReplyBy(date, time);
  return (
    <ActionForm action={saveAvailability} keep className="space-y-4">
      <input type="hidden" name="team" value={teamId} />
      {saved && <input type="hidden" name="question" value={saved.id} />}
      {saved && <input type="hidden" name="replyWas" value={saved.reply_by} />}
      {saved && <input type="hidden" name="replyWasInput" value={savedReply} />}
      <div>
        <label htmlFor="opponent" className={ui.label}>Opponent</label>
        <input id="opponent" name="opponent" className={ui.input} placeholder="Home XI" defaultValue={saved?.opponent} maxLength={LIMITS.opponent} required />
        <p className={`${ui.hint} mt-1.5`}>{HINTS.teamName}</p>
      </div>
      <div>
        <label htmlFor="venue" className={ui.label}>Ground</label>
        <input id="venue" name="venue" className={ui.input} placeholder="Sector 21 ground" defaultValue={saved?.venue} maxLength={LIMITS.ground} required />
        <p className={`${ui.hint} mt-1.5`}>{HINTS.ground}</p>
      </div>
      <div className="grid grid-cols-1 gap-x-2.5 gap-y-4 min-[350px]:grid-cols-2 [&>*]:min-w-0">
        <div>
          <label htmlFor="date" className={ui.label}>Date</label>
          <input id="date" name="date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={ui.input} required />
        </div>
        <div>
          <label htmlFor="time" className={ui.label}>Start time</label>
          <input id="time" name="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={ui.input} required />
        </div>
      </div>
      <div>
        <label htmlFor="replyBy" className={ui.label}>Reply by</label>
        <input id="replyBy" name="replyBy" type="datetime-local" value={replyBy} onChange={(e) => setReply(e.target.value)} className={`${ui.input} min-w-0`} required />
        <p className={`${ui.hint} mt-1.5`}>After this, only you can change answers.</p>
      </div>
      <div>
        <label htmlFor="needed" className={ui.label}>Players needed</label>
        <input id="needed" name="needed" type="number" inputMode="numeric" min={2} max={30} defaultValue={saved?.needed ?? 11} className={ui.input} required />
      </div>
      <div className="pb-3 pt-2">
        <SubmitButton pending={saved ? "Saving…" : "Asking…"}><span className="normal-case">{saved ? "Save Changes" : "Ask the Team"}</span></SubmitButton>
        <p className={`${ui.hint} mt-3 text-center text-balance`}>
          {saved
            ? "Answers already given stay. Players aren't told about changes, so share the link again if the date, time or ground moved."
            : "Your team gets a notification in CricSplit. Next, share the link in your WhatsApp group. Nobody owes anything from this."}
        </p>
      </div>
    </ActionForm>
  );
}
