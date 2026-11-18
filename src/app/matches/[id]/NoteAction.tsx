"use client";

import { useActionState, useEffect, useState } from "react";
import { SubmitButton } from "@/components/forms";
import { ui } from "@/components/ui";
import { useRefreshOnOk } from "@/components/useRefreshOnOk";
import { toast } from "@/components/Toaster";
import type { ActionResult } from "@/lib/actions/result";

/**
 * A small link that opens a one-line note and a button: for cancelling or
 * correcting an adjustment, questioning it, or answering a question.
 */
export function NoteAction({ action, fields, label, prompt, placeholder, submit, done, danger, noNote, choices }: {
  action: (prev: ActionResult, form: FormData) => Promise<ActionResult>;
  fields: Record<string, string>;
  /** The link that opens it. */
  label: string;
  /** The label above the note. */
  prompt?: string;
  placeholder?: string;
  submit: string;
  /** Shown at the top of the screen once done. */
  done: string;
  danger?: boolean;
  /** No note needed: the link itself does it. */
  noNote?: boolean;
  /** Two buttons instead of one, each sending its own value of `decision`. */
  choices?: { value: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(action, {});
  useRefreshOnOk(state);
  useEffect(() => {
    if (state.ok) { toast(done); setOpen(false); }
  }, [state, done]);

  if (noNote) {
    return (
      <form action={formAction} className="inline">
        {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <SubmitButton className="text-sm font-semibold text-pitch underline-offset-2 hover:underline" pending="…">{label}</SubmitButton>
        {state.error && <span className="ml-2 text-xs text-owe" role="alert">{state.error}</span>}
      </form>
    );
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className={`text-sm font-semibold underline-offset-2 hover:underline ${danger ? "text-owe" : "text-pitch"}`}>{label}</button>
    );
  }
  const id = `note-${Object.values(fields).join("-").slice(0, 40)}-${label.replace(/\W/g, "")}`;
  return (
    <form action={formAction} className="mt-2 w-full space-y-2 rounded-2xl bg-wash p-3">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label htmlFor={id} className="block text-xs font-semibold text-muted">{prompt ?? label}</label>
      <input id={id} name="note" required minLength={3} maxLength={300} placeholder={placeholder} autoFocus
        className="w-full rounded-xl border border-line bg-card px-3 py-2 text-sm outline-none focus:border-ink focus:ring-4 focus:ring-ink/10" />
      {state.error && <p className="text-xs text-owe" role="alert">{state.error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {choices ? choices.map((c) => (
          <SubmitButton key={c.value} name="decision" value={c.value} className={ui.buttonSmall} pending="Saving…">{c.label}</SubmitButton>
        )) : (
          <SubmitButton className={danger ? `${ui.buttonSmall} text-owe` : ui.buttonSmallPrimary} pending="Saving…">{submit}</SubmitButton>
        )}
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-muted">Cancel</button>
      </div>
    </form>
  );
}
