"use client";

import { useActionState, useCallback, useEffect } from "react";
import type { ActionResult } from "@/lib/actions/result";
import { FormError } from "./forms";
import { useRefreshOnOk } from "./useRefreshOnOk";
import { toast } from "./Toaster";
import { OFFLINE } from "@shared/errors";

/** Shown when a form can't reach CricSplit (no signal). Nothing was saved. The words live in shared/ (the app uses them too). */
export { OFFLINE };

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
}: {
  action: (prev: ActionResult, form: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  className?: string;
  success?: string;
  /** Show the confirmation at the top of the screen instead, for rows that disappear once saved. */
  floating?: boolean;
}) {
  // No signal: say so, instead of the save silently going nowhere (security round, group 4).
  const safeAction = useCallback(async (prev: ActionResult, form: FormData): Promise<ActionResult> => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return { error: OFFLINE };
    try {
      return await action(prev, form);
    } catch (e) {
      if (e instanceof TypeError && /fetch|network|load failed/i.test(e.message)) return { error: OFFLINE };
      throw e;
    }
  }, [action]);
  const [state, formAction] = useActionState(safeAction, {});
  useRefreshOnOk(state);
  useEffect(() => {
    if (state.ok && success && floating) toast(success);
  }, [state, success, floating]);
  return (
    <form action={formAction} className={className}>
      {children}
      <FormError message={state.error} />
      {state.ok && success && !floating && (
        <p className="rounded-2xl bg-turf px-3.5 py-2.5 text-sm text-pitch" role="status">
          {success}
        </p>
      )}
    </form>
  );
}
