"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton, Pending } from "@/components/forms";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";
import { createClient } from "@/lib/supabase/client";
import { formatPhone } from "@/lib/format";
import { cancelNumberChange, numberChanged, requestNumberChange } from "./actions";

export interface NumberChangeState {
  email: { state: "none" | "unverified" | "verified"; email: string | null; trusted_from: string | null };
  deletion_pending: boolean;
  next_allowed: string | null;
  request: { target: string; confirmed: boolean; code_until: string | null; link_until: string } | null;
}

const RESEND_SECONDS = 30;

/** The steps: new number → link to your email → WhatsApp code to the new number. */
export function NumberChange({ state }: { state: NumberChangeState }) {
  const router = useRouter();
  const req = state.request;
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  // While waiting for the email link, look again every few seconds.
  useEffect(() => {
    if (!req || req.confirmed) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [req, router]);
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function cancel() {
    setBusy(true);
    await cancelNumberChange();
    setBusy(false);
    setSent(false);
    router.refresh();
  }

  async function sendCode() {
    if (!req) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.updateUser({ phone: "+" + req.target });
    setBusy(false);
    if (error) {
      setError(error.status === 429 ? "Too many codes asked for. Please wait a few minutes and try again."
        : error.message && !/database error|unexpected/i.test(error.message) ? error.message
        : "We couldn't send the code. Tap the email link again, or start over.");
      return;
    }
    setSent(true);
    setCode("");
    setResendIn(RESEND_SECONDS);
  }

  async function check() {
    if (!req) return;
    if (!/^[0-9]{6}$/.test(code)) return setError("Enter the 6-digit code from WhatsApp.");
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.verifyOtp({ phone: "+" + req.target, token: code, type: "phone_change" });
    if (error) {
      setBusy(false);
      return setError("That code didn't work. Check it, or ask for a new one.");
    }
    await numberChanged();
    router.replace("/profile?number=changed");
    router.refresh();
  }

  // 1. Which number?
  if (!req) {
    return (
      <ActionForm action={requestNumberChange} className="space-y-4">
        <div>
          <label htmlFor="new-phone" className={ui.label}>New mobile number</label>
          <div className="flex items-center gap-2.5">
            <span className="font-semibold text-muted">+91</span>
            <input id="new-phone" name="phone" className={ui.input} type="tel" inputMode="tel" autoComplete="tel-national"
              placeholder="98765 43210" required />
          </div>
          <p className={`${ui.hint} mt-1.5`}>
            We&apos;ll email a link to <b className="normal-case">{state.email.email}</b>. After you confirm it, a WhatsApp code goes to the new number.
          </p>
        </div>
        <SubmitButton>Email me the link</SubmitButton>
      </ActionForm>
    );
  }

  // 2. Waiting for the email link.
  if (!req.confirmed) {
    return (
      <div className={`${ui.card} space-y-3 p-[1.125rem]`} role="status">
        <p className="text-lg font-[550]">Check your email</p>
        <p className="text-sm text-muted">
          We sent a link to <b className="normal-case text-ink">{state.email.email}</b> to change your number to{" "}
          <b className="text-ink">{formatPhone(req.target)}</b>. Open it and press Confirm (check spam too). This page moves on by itself.
        </p>
        <button type="button" onClick={() => router.refresh()} className={ui.buttonGhost}>I&apos;ve confirmed it</button>
        <button type="button" onClick={cancel} disabled={busy} className="min-h-11 w-full text-[15px] font-semibold text-muted">Cancel the change</button>
      </div>
    );
  }

  // 3. Link confirmed: WhatsApp code to the new number.
  return (
    <div className={`${ui.card} space-y-3 p-[1.125rem]`}>
      <p className="rounded-2xl bg-turf px-3.5 py-2.5 text-sm text-pitch" role="status">Email confirmed.</p>
      {!sent ? (
        <>
          <p className="text-sm text-muted">
            Now we&apos;ll send a code on WhatsApp to your new number, <b className="text-ink">{formatPhone(req.target)}</b>. It comes
            from {APP.name} ({APP.whatsappNumber}). Ask for it within 15 minutes of confirming the link.
          </p>
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button type="button" onClick={sendCode} disabled={busy} className={ui.button}>
            {busy ? <Pending>Sending…</Pending> : <span>Send code <span className="normal-case">on</span> WhatsApp</span>}
          </button>
        </>
      ) : (
        <div className="space-y-3">
          <label htmlFor="change-code" className={ui.label}>Enter the code sent to {formatPhone(req.target)}</label>
          <input id="change-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••"
            value={code} onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void check(); } }}
            className={`${ui.input} numerals text-center text-2xl tracking-[0.5em]`} disabled={busy} autoFocus />
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button type="button" onClick={check} className={ui.button} disabled={busy || code.length !== 6}>
            {busy ? <Pending>Changing…</Pending> : "Change my number"}
          </button>
          <button type="button" onClick={sendCode} disabled={busy || resendIn > 0} className="w-full text-sm font-semibold text-pitch disabled:text-muted">
            {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
          </button>
        </div>
      )}
      <button type="button" onClick={cancel} disabled={busy} className="min-h-11 w-full text-[15px] font-semibold text-muted">Cancel the change</button>
    </div>
  );
}
