"use client";

import { Pending } from "@/components/forms";
import { APP } from "@/config/app";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ui } from "@/components/ui";
import { useBotCheck } from "@/components/BotCheck";
import { isJunkMobile, toE164 } from "@/lib/phone";
import { afterLogin } from "@/lib/actions/sessions";
import { codeRequest, codeScreenNumber, LOGIN_TEXT, RESEND_SECONDS, sendCodeErrorText } from "@shared/login";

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
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const attempt = useRef(0);
  const woken = useRef(false);
  const [resendIn, setResendIn] = useState(0);
  // The bot check loads when he uses the number box, not for people only looking (owner, 28 Dec 2026).
  const botCheck = useBotCheck(undefined, { onDemand: true });

  /** He's about to ask for a code: start the bot check, and wake the code sender (it sleeps when nobody logs in). */
  function getReady() {
    botCheck.start();
    if (woken.current) return;
    woken.current = true;
    void fetch("/api/auth/send-sms", { cache: "no-store" }).catch(() => {});
  }

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  /** null when it went out; otherwise what to tell him. The latest try counts: he may have changed the number meanwhile. */
  async function sendCode(target: string) {
    const mine = ++attempt.current;
    setSending(true);
    setSent(false);
    setError(null);
    let text: string | null = null;
    try {
      const captchaToken = await botCheck.getToken();
      const { error } = await createClient().auth.signInWithOtp(codeRequest(target, captchaToken));
      if (error) text = await sendCodeErrorText(error, signupsOpen);
    } catch {
      text = LOGIN_TEXT.couldNotSend;
    }
    if (mine !== attempt.current) return;
    setSending(false);
    if (text === null) {
      setSent(true);
      setResendIn(RESEND_SECONDS);
    }
    return text;
  }

  async function onPhoneSubmit(e: React.FormEvent) {
    e.preventDefault();
    const e164 = toE164(phoneInput);
    if (!e164) {
      setError(LOGIN_TEXT.badNumber);
      return;
    }
    if (isJunkMobile(e164)) {
      setError(LOGIN_TEXT.junkNumber);
      return;
    }
    // The code screen comes at once, while WhatsApp is still taking the message, about 4 seconds (owner, 28 Dec 2026).
    // If it couldn't go out, he's back at his number with the reason.
    setPhone(e164);
    setCode("");
    setStep("code");
    const problem = await sendCode(e164);
    if (problem) {
      setStep("phone");
      setError(problem);
    }
  }

  async function onCodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    // The keyboard's own button: the same rules as the Log in button.
    if (busy) return;
    if (sending) return setError(LOGIN_TEXT.notSentYet);
    if (!/^[0-9]{6}$/.test(code)) {
      setError(LOGIN_TEXT.badCode);
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.verifyOtp({ phone, token: code, type: "sms" });
    if (error) {
      setBusy(false);
      setError(LOGIN_TEXT.wrongCode);
      return;
    }
    await afterLogin();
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
    <div>
      {step === "phone" ? (
        <form onSubmit={onPhoneSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="phone" className={ui.label}>
              Mobile number
            </label>
            <div className="flex items-center gap-2.5">
              <span className="font-semibold text-muted">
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
                onPointerDown={getReady}
                onChange={(e) => { getReady(); setPhoneInput(e.target.value); }}
                disabled={busy}
                autoFocus
              />
            </div>
            <p className={`${ui.hint} mt-2`}>We'll send a 6-digit code to this number on WhatsApp. <span className="whitespace-nowrap">No password.</span></p>
          </div>
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button className={ui.button} disabled={busy || phoneInput.trim() === ""}>
            <span>Send code <span className="normal-case">on</span> WhatsApp</span>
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
          <p className="text-balance text-center text-[15px] text-muted">
            Already added by your captain? Use the same number and your matches will be waiting.
          </p>
        </form>
      ) : (
        <form onSubmit={onCodeSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="code" className={ui.label}>
              Enter the code sent to {codeScreenNumber(phone)}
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
            <p className={`${ui.hint} mt-2 min-h-[2lh]`} role="status" data-testid="code-status">
              {sending ? <Pending>Sending your code to WhatsApp</Pending>
                : <>{sent && <span className="font-semibold text-pitch">Code sent. </span>}Check WhatsApp for a message from CricSplit. The code expires in 5 minutes.</>}
            </p>
          </div>
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button className={ui.button} disabled={busy || sending || code.length !== 6}>
            {busy ? <Pending>Checking…</Pending> : "Log in"}
          </button>
          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              className={ui.link}
              onClick={() => {
                attempt.current++;
                setSending(false);
                setStep("phone");
                setError(null);
              }}
            >
              Change number
            </button>
            <button
              type="button"
              className={`${ui.link} disabled:text-muted disabled:no-underline`}
              disabled={busy || sending || resendIn > 0}
              onClick={async () => { const problem = await sendCode(phone); if (problem) setError(problem); }}
            >
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
            </button>
          </div>
        </form>
      )}
      {botCheck.element && <div className="mt-4">{botCheck.element}</div>}
    </div>
  );
}
