"use client";

import { Pending } from "@/components/forms";
import { APP } from "@/config/app";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ui } from "@/components/ui";
import { toE164 } from "@/lib/phone";

const RESEND_SECONDS = 30;

/**
 * Adds a verified mobile number to a Google login. If the number already
 * belongs to another CricSplit account, Supabase refuses it and we send the
 * player to log in with that number instead, so nobody gets two accounts.
 */
export function VerifyPhoneForm({ next }: { next: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "code" | "taken">("phone");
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
    const { error } = await createClient().auth.updateUser({ phone: target });
    setBusy(false);
    if (!error) {
      setResendIn(RESEND_SECONDS);
      return true;
    }
    if (error.code === "phone_exists" || /already.*registered|already exists/i.test(error.message)) {
      setStep("taken");
    } else if (error.status === 429) {
      setError("Too many attempts. Please wait a few minutes and try again.");
    } else {
      setError(error.message || "We couldn't send your code. Please try again.");
    }
    return false;
  }

  async function onPhoneSubmit(e: React.FormEvent) {
    e.preventDefault();
    const e164 = toE164(phoneInput);
    if (!e164) return setError("Enter your 10-digit mobile number.");
    setPhone(e164);
    if (await sendCode(e164)) {
      setCode("");
      setStep("code");
    }
  }

  async function onCodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[0-9]{6}$/.test(code)) return setError("Enter the 6-digit code from WhatsApp.");
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.verifyOtp({ phone, token: code, type: "phone_change" });
    if (error) {
      setBusy(false);
      return setError("That code didn't work. Check it, or ask for a new one.");
    }
    router.replace(next);
    router.refresh();
  }

  async function useNumberLogin() {
    setBusy(true);
    await createClient().auth.signOut();
    window.location.assign("/");
  }

  if (step === "taken") {
    return (
      <div className={`${ui.card} space-y-4 p-[1.125rem]`} role="alert">
        <p className="text-lg font-[550]">This number is already registered</p>
        <p className="text-sm text-muted">
          {phoneInput} already has a CricSplit account. Log in with that mobile number instead; the code comes on WhatsApp.
        </p>
        <button type="button" onClick={useNumberLogin} disabled={busy} className={ui.button}>
          Log in with my mobile number
        </button>
        <button type="button" onClick={() => setStep("phone")} className={`${ui.buttonGhost}`}>
          Use a different number
        </button>
      </div>
    );
  }

  return (
    <div>
      {step === "phone" ? (
        <form onSubmit={onPhoneSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="phone" className={ui.label}>Mobile number</label>
            <div className="flex items-center gap-2.5">
              <span className="font-semibold text-muted">+91</span>
              <input id="phone" className={ui.input} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="98765 43210"
                value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} disabled={busy} />
            </div>
            <p className={`${ui.hint} mt-1.5`}>We&apos;ll send a 6-digit code to this number on WhatsApp.</p>
          </div>
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button type="submit" className={ui.button} disabled={busy}>{busy ? <Pending>Sending…</Pending> : <span>Send code <span className="normal-case">on</span> WhatsApp</span>}</button>
        </form>
      ) : (
        <form onSubmit={onCodeSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="code" className={ui.label}>Code sent to {phone}</label>
            <p className={`${ui.hint} -mt-0.5 mb-2`}>On WhatsApp, from {APP.name} ({APP.whatsappNumber}).</p>
            <input id="code" className={`${ui.input} numerals text-center text-2xl tracking-[0.4em]`} inputMode="numeric"
              autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              disabled={busy} autoFocus />
          </div>
          {error && <p className={ui.error} role="alert">{error}</p>}
          <button type="submit" className={ui.button} disabled={busy}>{busy ? <Pending>Checking…</Pending> : "Verify"}</button>
          <div className="flex justify-between text-sm">
            <button type="button" className={ui.link} onClick={() => setStep("phone")}>Change number</button>
            <button type="button" className={`${ui.link} disabled:text-muted disabled:no-underline`} disabled={resendIn > 0 || busy}
              onClick={() => sendCode(phone)}>
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
