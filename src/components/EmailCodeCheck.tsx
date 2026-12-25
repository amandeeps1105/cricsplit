"use client";

import { Pending } from "./forms";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ui } from "@/components/ui";
import { checkMyEmailCode, sendMyEmailCode } from "@/lib/actions/sessions";

const RESEND_SECONDS = 60;

/**
 * A 6-digit code sent to the account's own email: before a number unused for
 * 6 months can be used again, and on each new admin login. The database decides
 * who needs it and checks the code.
 */
export function EmailCodeCheck({ email, title, intro, done }: {
  /** Masked, e.g. "am•••@gmail.com". */
  email: string | null;
  title: string;
  intro: string;
  /** Where to go once the code is right (refreshes the page when not given). */
  done?: string;
}) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function send() {
    setBusy(true);
    setError(null);
    const r = await sendMyEmailCode();
    setBusy(false);
    if (r.error) return setError(r.error);
    setSent(true);
    setCode("");
    setResendIn(RESEND_SECONDS);
  }

  async function check() {
    if (!/^[0-9]{6}$/.test(code)) return setError("Enter the 6-digit code from the email.");
    setBusy(true);
    setError(null);
    const r = await checkMyEmailCode(code);
    if (r.error) {
      setBusy(false);
      return setError(r.error);
    }
    if (done) router.replace(done);
    router.refresh();
  }

  return (
    <div className={`${ui.card} space-y-3 p-[1.125rem]`}>
      <p className="font-semibold">{title}</p>
      <p className="text-sm text-muted">{intro}</p>
      {!email ? (
        <p className={ui.error} role="alert">This account has no confirmed email. Email hello@cricsplit.com and we&apos;ll help.</p>
      ) : !sent ? (
        <>
          <p className="text-sm">We&apos;ll email a 6-digit code to <strong>{email}</strong>.</p>
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button type="button" onClick={send} disabled={busy} className={ui.button}>
            {busy ? <Pending>Sending…</Pending> : "Email me a code"}
          </button>
        </>
      ) : (
        <div className="space-y-3" role="group" aria-label={title}>
          <label htmlFor="email-code" className={ui.label}>Enter the code we emailed to {email}</label>
          <input id="email-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••"
            value={code} onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void check(); } }}
            className={`${ui.input} numerals text-center text-2xl tracking-[0.5em]`} disabled={busy} autoFocus />
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button type="button" onClick={check} className={ui.button} disabled={busy || code.length !== 6}>{busy ? <Pending>Checking…</Pending> : "Confirm"}</button>
          <button type="button" onClick={send} disabled={busy || resendIn > 0} className="min-h-11 w-full text-[15px] font-semibold text-ink disabled:text-muted">
            {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
          </button>
          <p className="text-xs text-muted">Not there? Check spam. The code works for 10 minutes.</p>
        </div>
      )}
    </div>
  );
}
