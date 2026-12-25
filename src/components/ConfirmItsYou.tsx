"use client";

import { Pending } from "./forms";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ui } from "@/components/ui";
import { formatPhone } from "@/lib/format";
import { APP } from "@/config/app";
import { useBotCheck } from "@/components/BotCheck";
import { codeRequest } from "@shared/login";

const RESEND_SECONDS = 30;

/**
 * Prove it's really you before something sensitive: we send a WhatsApp code to
 * your registered number (the same kind of code as logging in); people who only
 * use Google sign in with Google again. Used before deleting an account,
 * before the admin pages and before changing a saved UPI ID. The database checks how recent the code was.
 */
export function ConfirmItsYou({ phone, title, codeLabel, next, admin = false }: {
  phone: string | null;
  /** e.g. "1. Confirm it's you" */
  title: string;
  /** The label above the code box. */
  codeLabel: string;
  /** Where Google sends you back to. */
  next: string;
  /** The admin pages: this open login keeps its email check when its WhatsApp code is confirmed again. */
  admin?: boolean;
}) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const botCheck = useBotCheck();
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
    // The same bot check as the login screen: with CAPTCHA on in Supabase Auth, a code asked for
    // without it is refused (found 6 Dec 2026: admin, UPI ID, email and delete all stopped working).
    const captchaToken = await botCheck.getToken();
    const req = codeRequest("+" + phone, captchaToken);
    const { error } = await createClient().auth.signInWithOtp({ ...req, options: { ...req.options, shouldCreateUser: false } });
    setBusy(false);
    if (error) {
      setError(error.status === 429 ? "Too many codes asked for. Please wait a few minutes and try again."
        : error.code === "captcha_failed" ? "The quick bot check didn't finish. Please try again."
        : "We couldn't send the code. Please try again.");
      return;
    }
    setSent(true);
    setCode("");
    setResendIn(RESEND_SECONDS);
  }

  async function check() {
    if (!phone) return;
    if (!/^[0-9]{6}$/.test(code)) return setError("Enter the 6-digit code from WhatsApp.");
    setBusy(true);
    setError(null);
    if (admin) await createClient().rpc("start_admin_reconfirm");   // if it fails, the email code is simply asked for
    const { error } = await createClient().auth.verifyOtp({ phone: "+" + phone, token: code, type: "sms" });
    if (error) {
      setBusy(false);
      return setError("That code didn't work. Check it, or ask for a new one.");
    }
    router.refresh();
  }

  async function google() {
    setBusy(true);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    if (admin) await createClient().rpc("start_admin_reconfirm");
    const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) {
      setBusy(false);
      setError("Google sign-in isn't available right now.");
    }
  }

  if (!phone) {
    return (
      <div className={`${ui.card} space-y-3 p-[1.125rem]`}>
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-muted">Sign in with Google again to confirm. You&apos;ll come straight back here.</p>
        {error && <p className={ui.error} role="alert">{error}</p>}
        <button type="button" onClick={google} disabled={busy} className={ui.buttonGhost}>
          {busy ? "Opening Google…" : "Confirm with Google"}
        </button>
      </div>
    );
  }

  return (
    <div className={`${ui.card} space-y-3 p-[1.125rem]`}>
      <p className="font-semibold">{title}</p>
      {!sent ? (
        <>
          <p className="text-sm text-muted">
            We&apos;ll send a code on WhatsApp to your registered number, {formatPhone(phone)}. It comes from {APP.name} ({APP.whatsappNumber}),
            the same as when you log in.
          </p>
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button type="button" onClick={send} disabled={busy} className={ui.button}>
            {busy ? <Pending>Sending…</Pending> : <span>Send code <span className="normal-case">on</span> WhatsApp</span>}
          </button>
        </>
      ) : (
        // Not a <form>: this can sit inside another form (the Profile details), so Enter
        // checks the code here instead of submitting the outer form.
        <div className="space-y-3" role="group" aria-label={title}>
          <label htmlFor="confirm-code" className={ui.label}>{codeLabel}</label>
          <input id="confirm-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••"
            value={code} onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void check(); } }}
            className={`${ui.input} numerals text-center text-2xl tracking-[0.5em]`} disabled={busy} autoFocus />
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button type="button" onClick={check} className={ui.button} disabled={busy || code.length !== 6}>{busy ? <Pending>Checking…</Pending> : "Confirm"}</button>
          <button type="button" onClick={send} disabled={busy || resendIn > 0} className="min-h-11 w-full text-[15px] font-semibold text-ink disabled:text-muted">
            {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
          </button>
        </div>
      )}
      {botCheck.element}
    </div>
  );
}
