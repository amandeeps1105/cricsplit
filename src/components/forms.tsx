"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { ui } from "./ui";

/** Submit button that shows progress while its form is saving. */
export function SubmitButton({
  children,
  pending: pendingLabel,
  className = ui.button,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { pending?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || rest.disabled} {...rest}>
      {pending ? (pendingLabel ?? "Saving…") : children}
    </button>
  );
}

/**
 * A button that asks "Are you sure?" inline before submitting, for actions
 * that are hard to undo (remove a player, hand over captaincy, finalize).
 */
export function ConfirmSubmit({
  label,
  confirmLabel,
  question,
  className = ui.buttonSmall,
  confirmClassName = ui.buttonDanger,
}: {
  label: string;
  confirmLabel: string;
  question: string;
  className?: string;
  confirmClassName?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className={className} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted">{question}</span>
      <SubmitButton className={confirmClassName} pending="Working…">
        {confirmLabel}
      </SubmitButton>
      <button type="button" className={ui.buttonSmall} onClick={() => setAsking(false)}>
        Cancel
      </button>
    </span>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p className={ui.error} role="alert">
      {message}
    </p>
  );
}
