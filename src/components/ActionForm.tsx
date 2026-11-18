"use client";

import { useActionState, useEffect } from "react";
import type { ActionResult } from "@/lib/actions/result";
import { FormError } from "./forms";
import { useRefreshOnOk } from "./useRefreshOnOk";
import { toast } from "./Toaster";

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
  const [state, formAction] = useActionState(action, {});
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
