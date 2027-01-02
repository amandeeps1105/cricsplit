"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ActionResult } from "@/lib/actions/result";
import { createPortal } from "react-dom";
import { FormError, Pending, SavedContext, Tick } from "./forms";
import { useRefreshOnOk } from "./useRefreshOnOk";
import { useSaveKey } from "./useSaveKey";
import { ui } from "./ui";
import { toast } from "./Toaster";
import { answerLost, OFFLINE, UNSURE, UNSURE_SAFE } from "@shared/errors";

/** Shown when a form can't reach CricSplit (no signal). Nothing was saved. The words live in shared/ (the app uses them too). */
export { OFFLINE };

/** What "Check before you record" shows before a money form saves (owner, 5 Dec 2026). */
export interface ConfirmSpec {
  title: string;
  body: React.ReactNode;
  /** A heads-up in gold above the question, e.g. the same amount already In Review. */
  warning?: string | null;
  /** A heads-up that has to be looked up first (the same payment used twice, 2 Jan 2027): Yes waits for it, a few seconds at most. */
  later?: Promise<string | null>;
  yes: string;
  /** Once saved, the box says so for a moment, with a tick (owner, 28 Dec 2026). */
  done?: { title: string; line: string };
}

/** Nothing to refresh yet: the next page is about to open, or the box still shows its tick. */
const STAY: ActionResult = {};

/** How long a tick is shown: on the button before the next page is asked for (at 0.4 s a light page replaced it before the owner saw it), and in the box. */
const TICK_MS = 1000, BOX_MS = 2000;

/**
 * Saved: the button shows its tick, then the next page opens; once it's there, everything kept in memory (Home, the team) is
 * refreshed. In that order, so the page isn't fetched twice before it shows. Not tied to the form still being on the page.
 */
function openNext(router: ReturnType<typeof useRouter>, to: string) {
  const here = window.location.href;
  setTimeout(() => {
    if (window.location.href !== here) { router.refresh(); return; } // he went somewhere else meanwhile
    router.push(to);
    const since = Date.now();
    const wait = setInterval(() => {
      if (window.location.href === here && !here.endsWith(to) && Date.now() - since < 30_000) return;
      clearInterval(wait);
      router.refresh();
    }, 100);
  }, TICK_MS);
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
  const router = useRouter();
  // No signal: say so, instead of the save silently going nowhere (security round, group 4).
  const safeAction = useCallback(async (prev: ActionResult, form: FormData): Promise<ActionResult> => {
    const told = (r: ActionResult) => { onResult?.(r, form); return r; };
    if (typeof navigator !== "undefined" && navigator.onLine === false) return told({ error: OFFLINE });
    if (once) form.set("save_key", saveKey.now());
    try {
      const r = await action(prev, form);
      const sure = r.error !== UNSURE;
      if (sure) saveKey.renew();
      if (r.to) openNext(router, r.to);
      return told(sure || !once ? r : { ...r, error: UNSURE_SAFE });
    } catch (e) {
      if (answerLost(e)) return told({ error: once ? UNSURE_SAFE : UNSURE });
      throw e;
    }
  }, [action, onResult, once, saveKey, router]);
  const [state, formAction] = useActionState(safeAction, {});
  const saving = useMemo(() => ({ saved: !!state.to, answer: state }), [state]);
  const formRef = useRef<HTMLFormElement>(null);
  // A plain browser listener: React doesn't pass on its own reset to onReset.
  useEffect(() => {
    const form = formRef.current;
    if (!keep || !form) return;
    const stop = (e: Event) => e.preventDefault();
    form.addEventListener("reset", stop);
    return () => form.removeEventListener("reset", stop);
  }, [keep]);
  useEffect(() => {
    if (state.ok && success && floating) toast(success);
    if (state.gone) toast(state.gone);
  }, [state, success, floating]);
  const [asking, setAsking] = useState<{ form: FormData; spec: ConfirmSpec; saving?: boolean; done?: boolean } | null>(null);
  // The box stays up (Saving…) until the save answers, so a second tap can't land on the page behind it.
  useEffect(() => { setAsking((a) => (a?.spec.done && state.ok ? { ...a, saving: false, done: true } : null)); }, [state]);
  const done = !!asking?.done;
  // The page refreshes once the tick has been seen (the row it stands in may go).
  useRefreshOnOk(state.to || done ? STAY : state);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setAsking(null), BOX_MS);
    return () => clearTimeout(t);
  }, [done]);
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
      <SavedContext.Provider value={saving}>{children}</SavedContext.Provider>
      {asking && (
        <ConfirmDialog spec={asking.spec} saving={!!asking.saving} done={done} onNo={() => { if (!asking.saving) setAsking(null); }}
          onYes={() => {
            if (asking.saving || asking.done) return;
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

/** How long Yes waits for a looked-up warning; without an answer he carries on without it. */
const LATER_MS = 6000;
function useLater(later?: Promise<string | null>) {
  const [answer, setAnswer] = useState<{ of: Promise<string | null>; text: string | null } | null>(null);
  useEffect(() => {
    if (!later) return;
    let on = true;
    const tell = (text: string | null) => { if (on) { on = false; setAnswer({ of: later, text }); } };
    const t = setTimeout(() => tell(null), LATER_MS);
    later.then(tell, () => tell(null));
    return () => { on = false; clearTimeout(t); };
  }, [later]);
  const mine = answer?.of === later ? answer : null;
  return { checking: !!later && !mine, text: mine?.text ?? null };
}

/** The "Check before you record" box: the details written out, Go back or Yes. On <body>, so it stands above the bottom bar on every screen. */
function ConfirmDialog({ spec, saving, done, onYes, onNo }: { spec: ConfirmSpec; saving: boolean; done: boolean; onYes: () => void; onNo: () => void }) {
  const { checking, text: found } = useLater(spec.later);
  const warning = [found, spec.warning].filter(Boolean).join(" ");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onNo();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNo]);
  if (done && spec.done) {
    return createPortal(
      <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={onNo}>
        <div role="status" className="w-full max-w-md rounded-[2rem] bg-card p-6 pb-8 text-center text-ink shadow-xl" data-testid="done-box">
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-pitch text-card"><Tick size={34} /></span>
          <p className="mt-3.5 text-xl font-bold">{spec.done.title}</p>
          <p className="numerals mt-1 text-[15px] text-muted">{spec.done.line}</p>
        </div>
      </div>,
      document.body,
    );
  }
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={onNo}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body"
        className="w-full max-w-md rounded-[2rem] bg-card p-6 text-ink shadow-xl" onClick={(e) => e.stopPropagation()} data-testid="confirm-box">
        <h2 id="confirm-title" className="text-lg font-bold">{spec.title}</h2>
        <div id="confirm-body" className="mt-2 space-y-2 text-[15px]">{spec.body}</div>
        {warning && (
          <p className="mt-3 rounded-2xl bg-gold-soft px-3.5 py-2.5 text-sm font-medium text-gold-ink" role="note">{warning}</p>
        )}
        <div className="mt-5 flex gap-2.5">
          <button type="button" onClick={onNo} autoFocus disabled={saving} className={`${ui.buttonGhost} flex-1`}>Go back</button>
          <button type="button" onClick={() => { if (!checking) onYes(); }} aria-disabled={saving || checking} className={`${ui.button} flex-1`}>
            {saving ? <Pending>Saving…</Pending> : checking ? <Pending>Checking…</Pending> : spec.yes}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
