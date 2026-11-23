"use client";

import { APP } from "@/config/app";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ui } from "@/components/ui";
import { toE164 } from "@/lib/phone";
import { SIGNUPS_PAUSED } from "@/lib/auth/signups";

const RESEND_SECONDS = 30;

/** Whether new sign-ups are open (asks nothing about any number). */
async function signupsOpen() {
  const { data, error } = await createClient().rpc("signups_open");
  return error ? true : data !== false;
}

export function LoginForm({ next, googleEnabled }: { next: string; googleEnabled: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function sendCode(target: string) {
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOtp({ phone: target });
    if (error) {
      // A new number is refused while sign-ups are paused.
      const paused = error.status !== 429 && !(await signupsOpen());
      setBusy(false);
      setError(
        error.status === 429
          ? "Too many attempts. Please wait a few minutes and try again."
          : paused
            ? SIGNUPS_PAUSED
            : /database error/i.test(error.message ?? "")
              // e.g. a number just moved off an account is held for 7 days.
              ? "This number can't be used right now. If it was just moved off a CricSplit account, it can be used again 7 days later."
              : error.message || "We couldn't send your code. Please try again.",
      );
      return false;
    }
    setBusy(false);
    setResendIn(RESEND_SECONDS);
    return true;
  }

  async function onPhoneSubmit(e: React.FormEvent) {
    e.preventDefault();
    const e164 = toE164(phoneInput);
    if (!e164) {
      setError("Enter your 10-digit mobile number.");
      return;
    }
    setPhone(e164);
    if (await sendCode(e164)) {
      setCode("");
      setStep("code");
    }
  }

  async function onCodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[0-9]{6}$/.test(code)) {
      setError("Enter the 6-digit code from WhatsApp.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.verifyOtp({ phone, token: code, type: "sms" });
    if (error) {
      setBusy(false);
      setError("That code didn't work. Check it, or ask for a new one.");
      return;
    }
    router.replace(next);
    router.refresh();
  }

  async function onGoogle() {
    setBusy(true);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) {
      setBusy(false);
      setError("Google sign-in isn't available right now.");
    }
  }

  return (
    <div className={`${ui.card} p-5`}>
      {step === "phone" ? (
        <form onSubmit={onPhoneSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="phone" className={ui.label}>
              Mobile number
            </label>
            <div className="flex gap-2">
              <span className="flex items-center rounded-2xl border border-line bg-wash px-3.5 text-base font-medium text-muted">
                +91
              </span>
              <input
                id="phone"
                className={ui.input}
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="98765 43210"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                disabled={busy}
                autoFocus
              />
            </div>
            <p className={`${ui.hint} mt-2`}>We'll send a 6-digit code to this number on WhatsApp.</p>
          </div>
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button className={ui.button} disabled={busy || phoneInput.trim() === ""}>
            {busy ? "Sending…" : "Send code on WhatsApp"}
          </button>
          {googleEnabled && (
            <>
              <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted">
                <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
              </div>
              <button type="button" className={ui.buttonGhost} onClick={onGoogle} disabled={busy}>
                Continue with Google
              </button>
            </>
          )}
        </form>
      ) : (
        <form onSubmit={onCodeSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="code" className={ui.label}>
              Enter the code sent to {phone.replace(/^\+91/, "+91 ")}
            </label>
            <p className={`${ui.hint} -mt-0.5 mb-2`}>
              It&apos;s on WhatsApp from {APP.name} ({APP.whatsappNumber}). Save the number so you always recognise it.
            </p>
            <input
              id="code"
              className={`${ui.input} text-center text-2xl tracking-[0.5em]`}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="••••••"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
              disabled={busy}
              autoFocus
            />
            <p className={`${ui.hint} mt-2`}>Check WhatsApp for a message from CricSplit. The code expires in 10 minutes.</p>
          </div>
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button className={ui.button} disabled={busy || code.length !== 6}>
            {busy ? "Checking…" : "Log in"}
          </button>
          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              className={ui.link}
              onClick={() => {
                setStep("phone");
                setError(null);
              }}
            >
              Change number
            </button>
            <button
              type="button"
              className={`${ui.link} disabled:text-muted disabled:no-underline`}
              disabled={busy || resendIn > 0}
              onClick={() => sendCode(phone)}
            >
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
