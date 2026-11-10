"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ui } from "@/components/ui";
import { formatPhone } from "@/lib/format";
import { APP } from "@/config/app";

const RESEND_SECONDS = 30;

/**
 * Step 1 of deleting an account: prove it's really you. We send a WhatsApp code
 * to your registered number (the same kind of code as logging in); people who
 * only use Google sign in with Google again. The database only accepts a
 * deletion within 10 minutes of this.
 */
export function ConfirmItsYou({ phone }: { phone: string | null }) {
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
    if (!phone) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOtp({ phone: "+" + phone, options: { shouldCreateUser: false } });
    setBusy(false);
    if (error) {
      setError(error.status === 429 ? "Too many codes asked for. Please wait a few minutes and try again." : "We couldn't send the code. Please try again.");
      return;
    }
    setSent(true);
    setCode("");
    setResendIn(RESEND_SECONDS);
  }

  async function check(e: React.FormEvent) {
    e.preventDefault();
    if (!phone) return;
    if (!/^[0-9]{6}$/.test(code)) return setError("Enter the 6-digit code from WhatsApp.");
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.verifyOtp({ phone: "+" + phone, token: code, type: "sms" });
    if (error) {
      setBusy(false);
      return setError("That code didn't work. Check it, or ask for a new one.");
    }
    router.refresh();
  }

  async function google() {
    setBusy(true);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent("/profile/delete")}`;
    const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) {
      setBusy(false);
      setError("Google sign-in isn't available right now.");
    }
  }

  if (!phone) {
    return (
      <div className={`${ui.card} space-y-3 p-4`}>
        <p className="font-bold">1. Confirm it&apos;s you</p>
        <p className="text-sm text-muted">Sign in with Google again to confirm. You&apos;ll come straight back here.</p>
        {error && <p className={ui.error} role="alert">{error}</p>}
        <button type="button" onClick={google} disabled={busy} className={ui.buttonGhost}>
          {busy ? "Opening Google…" : "Confirm with Google"}
        </button>
      </div>
    );
  }

  return (
    <div className={`${ui.card} space-y-3 p-4`}>
      <p className="font-bold">1. Confirm it&apos;s you</p>
      {!sent ? (
        <>
          <p className="text-sm text-muted">
            We&apos;ll send a code on WhatsApp to your registered number, {formatPhone(phone)}. It comes from {APP.name} ({APP.whatsappNumber}),
            the same as when you log in.
          </p>
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button type="button" onClick={send} disabled={busy} className={ui.buttonGhost}>
            {busy ? "Sending…" : "Send code on WhatsApp"}
          </button>
        </>
      ) : (
        <form onSubmit={check} className="space-y-3">
          <label htmlFor="delete-code" className={ui.label}>
            Enter the code we just sent to confirm deleting your account
          </label>
          <input id="delete-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••"
            value={code} onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
            className={`${ui.input} numerals text-center text-2xl tracking-[0.5em]`} disabled={busy} autoFocus />
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button className={ui.button} disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Confirm"}</button>
          <button type="button" onClick={send} disabled={busy || resendIn > 0} className="w-full text-sm font-semibold text-pitch disabled:text-muted">
            {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
          </button>
        </form>
      )}
    </div>
  );
}
