import { shortDateTime } from "@/lib/format";

/**
 * Shown on the Pay screen for 48 hours after the collector's UPI ID changed:
 * if someone else got into their account, the money would go to the wrong person.
 */
export function UpiChangedWarning({ name, role, at }: { name: string; role: string; at: string }) {
  const first = name.split(" ")[0];
  return (
    <p className="mt-4 flex items-start gap-2 rounded-2xl bg-ball-soft px-3.5 py-2.5 text-sm text-owe" role="alert">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0" aria-hidden><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
      <span>
        <strong className="font-semibold">UPI ID changed recently</strong> ({shortDateTime(at)}). Check with {first}, your{" "}
        {role.toLowerCase()}, before paying: call or message them, not through a link someone sent you.
      </span>
    </p>
  );
}
