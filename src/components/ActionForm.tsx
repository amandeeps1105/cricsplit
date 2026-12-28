"use client";

import { startTransition, useActionState, useCallback, useEffect, useRef, useState } from "react";
import type { ActionResult } from "@/lib/actions/result";
import { createPortal } from "react-dom";
import { FormError, Pending } from "./forms";
import { useRefreshOnOk } from "./useRefreshOnOk";
import { useSaveKey } from "./useSaveKey";
import { ui } from "./ui";
import { toast } from "./Toaster";
import { OFFLINE, UNSURE, UNSURE_SAFE } from "@shared/errors";

/** Shown when a form can't reach CricSplit (no signal). Nothing was saved. The words live in shared/ (the app uses them too). */
export { OFFLINE };

/** What "Check before you record" shows before a money form saves (owner, 5 Dec 2026). */
export interface ConfirmSpec {
  title: string;
  body: React.ReactNode;
  /** A heads-up in gold above the question, e.g. the same amount already In Review. */
  warning?: string | null;
  yes: string;
}

/**
 * A form wired to a server action that returns { error?, ok? }. Shows the
 * error under the fields; the action redirects or refreshes on success.
 */
export function ActionForm({
  action,
  children,
  className = "space-y-4",
  success,
  floating = false,
  confirm,
  keep = false,
  onResult,
  once = false,
}: {
  action: (prev: ActionResult, form: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  className?: string;
  success?: string;
  /** Show the confirmation at the top of the screen instead, for rows that disappear once saved. */
  floating?: boolean;
  /** Ask first: returns what to show (or null to save straight away). Gets the form's values. */
  confirm?: (form: FormData) => ConfirmSpec | null;
  /**
   * Keep what was typed or picked when the save is refused. React empties a form after every save, refused ones
   * too. For forms that leave the page once saved.
   */
  keep?: boolean;
  /** Hears how each save went (no signal included), for buttons that show the tap before the server answers. */
  onResult?: (result: ActionResult, form: FormData) => void;
  /** Sends this form's own number, so a second try after a dropped connection can't save twice (costs, recorded payments). */
  once?: boolean;
}) {
  const saveKey = useSaveKey();
  // No signal: say so, instead of the save silently going nowhere (security round, group 4).
  const safeAction = useCallback(async (prev: ActionResult, form: FormData): Promise<ActionResult> => {
    const told = (r: ActionResult) => { onResult?.(r, form); return r; };
    if (typeof navigator !== "undefined" && navigator.onLine === false) return told({ error: OFFLINE });
    if (once) form.set("save_key", saveKey.now());
    try {
      const r = await action(prev, form);
      const sure = r.error !== UNSURE;
      if (sure) saveKey.renew();
      return told(sure || !once ? r : { ...r, error: UNSURE_SAFE });
    } catch (e) {
      if (e instanceof TypeError && /fetch|network|load failed/i.test(e.message)) return told({ error: once ? UNSURE_SAFE : UNSURE });
      throw e;
    }
  }, [action, onResult, once, saveKey]);
  const [state, formAction] = useActionState(safeAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  // A plain browser listener: React doesn't pass on its own reset to onReset.
  useEffect(() => {
    const form = formRef.current;
    if (!keep || !form) return;
    const stop = (e: Event) => e.preventDefault();
    form.addEventListener("reset", stop);
    return () => form.removeEventListener("reset", stop);
  }, [keep]);
  useRefreshOnOk(state);
  useEffect(() => {
    if (state.ok && success && floating) toast(success);
    if (state.gone) toast(state.gone);
  }, [state, success, floating]);
  const [asking, setAsking] = useState<{ form: FormData; spec: ConfirmSpec; saving?: boolean } | null>(null);
  // The box stays up (Saving…) until the save answers, so a second tap can't land on the page behind it.
  useEffect(() => { setAsking(null); }, [state]);
  const onSubmit = confirm
    ? (e: React.FormEvent<HTMLFormElement>) => {
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
        const form = new FormData(e.currentTarget, submitter);
        const spec = confirm(form);
        if (!spec) return;
        e.preventDefault();
        setAsking({ form, spec });
      }
    : undefined;
  return (
    <form action={formAction} onSubmit={onSubmit} ref={formRef} className={className}>
      {children}
      {asking && (
        <ConfirmDialog spec={asking.spec} saving={!!asking.saving} onNo={() => { if (!asking.saving) setAsking(null); }}
          onYes={() => {
            if (asking.saving) return;
            const f = asking.form;
            setAsking({ ...asking, saving: true });
            startTransition(() => formAction(f));
          }} />
      )}
      <FormError message={state.error} />
      {state.ok && success && !floating && (
        <p className="rounded-2xl bg-turf px-3.5 py-2.5 text-sm text-pitch" role="status">
          {success}
        </p>
      )}
    </form>
  );
}

/** The "Check before you record" box: the details written out, Go back or Yes. On <body>, so it stands above the bottom bar on every screen. */
function ConfirmDialog({ spec, saving, onYes, onNo }: { spec: ConfirmSpec; saving: boolean; onYes: () => void; onNo: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onNo();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNo]);
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={onNo}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body"
        className="w-full max-w-md rounded-[2rem] bg-card p-6 text-ink shadow-xl" onClick={(e) => e.stopPropagation()} data-testid="confirm-box">
        <h2 id="confirm-title" className="text-lg font-bold">{spec.title}</h2>
        <div id="confirm-body" className="mt-2 space-y-2 text-[15px]">{spec.body}</div>
        {spec.warning && (
          <p className="mt-3 rounded-2xl bg-gold-soft px-3.5 py-2.5 text-sm font-medium text-gold-ink" role="note">{spec.warning}</p>
        )}
        <div className="mt-5 flex gap-2.5">
          <button type="button" onClick={onNo} autoFocus disabled={saving} className={`${ui.buttonGhost} flex-1`}>Go back</button>
          <button type="button" onClick={onYes} aria-disabled={saving} className={`${ui.button} flex-1`}>
            {saving ? <Pending>Saving…</Pending> : spec.yes}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
