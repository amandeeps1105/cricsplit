"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/lib/actions/result";
import { FormError } from "./forms";
import { useRefreshOnOk } from "./useRefreshOnOk";

/**
 * A form wired to a server action that returns { error?, ok? }. Shows the
 * error under the fields; the action redirects or refreshes on success.
 */
export function ActionForm({
  action,
  children,
  className = "space-y-4",
  success,
}: {
  action: (prev: ActionResult, form: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  className?: string;
  success?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  useRefreshOnOk(state);
  return (
    <form action={formAction} className={className}>
      {children}
      <FormError message={state.error} />
      {state.ok && success && (
        <p className="rounded-xl bg-turf px-3.5 py-2.5 text-sm text-pitch" role="status">
          {success}
        </p>
      )}
    </form>
  );
}
