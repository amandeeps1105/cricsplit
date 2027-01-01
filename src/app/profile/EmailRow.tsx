"use client";

import { Pending } from "@/components/forms";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { VerifiedPill } from "@/components/kit";
import { ConfirmItsYou } from "@/components/ConfirmItsYou";
import { ui } from "@/components/ui";

const EMAIL_TAKEN = "That email already belongs to another CricSplit account.";
const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** Something that looks like an email, checked without patterns that slow down on long input. */
function looksLikeEmail(v: string) {
  if (v.length > 254 || /\s/.test(v)) return false;
  const at = v.indexOf("@");
  if (at < 1 || at !== v.lastIndexOf("@")) return false;
  const domain = v.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  return dot > 0 && domain.length - dot - 1 >= 2;
}

/**
 * The email on your login. Google users already have a verified one. Anyone can
 * add or change it; it only counts once you tap the link we email you. Only you
 * see it, never your captain or teammates.
 *
 * G2: adding or changing it needs a WhatsApp code first (the database checks it
 * too). A new email can be used to change your number 7 days after it's verified.
 */
export function EmailRow({
  email,
  verified,
  pending,
  canEdit,
  phone = null,
  fresh = true,
  trustedFrom = null,
  nextAllowed = null,
}: {
  email: string | null;
  verified: boolean;
  /** An address waiting for its confirmation link to be tapped. */
  pending: string | null;
  canEdit: boolean;
  /** Your login number, for the WhatsApp code. */
  phone?: string | null;
  /** A WhatsApp code (or login) in the last 10 minutes. */
  fresh?: boolean;
  /** When this email can be used to change your number. */
  trustedFrom?: string | null;
  /** Changed recently: when it can be changed again. */
  nextAllowed?: string | null;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const redirect = () => `${window.location.origin}/auth/confirm?next=${encodeURIComponent("/profile")}`;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const next = value.trim().toLowerCase();
    if (!looksLikeEmail(next)) return setError("That email doesn't look right.");
    if (next === email) return setError("That's already your email.");
    setBusy(true);
    setError(null);
    // On another account already, also written another way (a Gmail address without its dots)? The database refuses it too.
    const { data: taken } = await createClient().rpc("email_in_use", { p_email: next });
    if (taken === true) {
      setBusy(false);
      return setError(EMAIL_TAKEN);
    }
    const { error } = await createClient().auth.updateUser({ email: next }, { emailRedirectTo: redirect() });
    setBusy(false);
    if (error) {
      if (error.code === "email_exists" || /already.*registered/i.test(error.message)) {
        setError(EMAIL_TAKEN);
      } else if (error.status === 429) {
        setError("Too many emails asked for. Please wait a while and try again.");
      } else if (error.status && error.status >= 500) {
        // Refused by the database: the WhatsApp confirmation ran out, most likely.
        setError("Confirm it's you again with a WhatsApp code, then send the link.");
        router.refresh();
      } else {
        setError("We couldn't send the email. Please try again.");
      }
      return;
    }
    setEditing(false);
    setValue("");
    router.refresh();
  }

  async function resend() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    // Asking for the same new email again sends fresh links (to both addresses when two are
    // needed) and cancels the old ones. Supabase's own "resend" looks the account up by its
    // current email, so it silently sends nothing for a change, and nothing for a first email.
    const { error } = await createClient().auth.updateUser({ email: pending }, { emailRedirectTo: redirect() });
    setBusy(false);
    if (error) setError(error.status === 429 ? "Please wait a minute before asking again." : "We couldn't send it. Please try again.");
    else {
      setNotice(email ? "Sent again: two new links. Use these; the old ones no longer work." : "Sent again. Use the new link; the old one no longer works.");
      router.refresh();
    }
  }

  async function cancelPending() {
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc("cancel_email_change");
    setBusy(false);
    if (error) setError("We couldn't cancel it. Please try again.");
    else router.refresh();
  }

  const trustLater = verified && trustedFrom && new Date(trustedFrom) > new Date();
  const waitUntil = nextAllowed && new Date(nextAllowed) > new Date() ? nextAllowed : null;

  return (
    <div className="p-4" id="email">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold capitalize text-muted">Email</p>
          <p className="truncate font-semibold normal-case">{email ?? "Not added yet"}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {email && <VerifiedPill ok={!!verified} />}
            {!canEdit && !email && <span className="text-xs text-muted">Adding an email is coming soon.</span>}
          </div>
          {trustLater && (
            <p className="mt-1 text-xs text-muted">Can be used to change your number from {when.format(new Date(trustedFrom!))}.</p>
          )}
          {!email && !pending && canEdit && (
            <p className="mt-1 text-xs text-muted">You&apos;ll need it to change your number one day.</p>
          )}
        </div>
        {canEdit && !editing && !waitUntil && (
          <button type="button" onClick={() => { setEditing(true); setError(null); setNotice(null); }}
            className={`${email ? ui.buttonSmall : ui.buttonSmallPrimary} shrink-0`}>
            {email ? "Change" : "Add & verify"}
          </button>
        )}
      </div>

      {pending && !editing && (
        <div className="mt-3 rounded-2xl bg-gold-soft px-3.5 py-3 text-sm text-gold-ink">
          {email ? (
            <p>
              For your safety we sent <b>two links</b>: one to <b className="normal-case">{pending}</b> and one to your
              current email, <b className="normal-case">{email}</b>. Tap both within an hour to finish (check spam too).
              Until then your email stays <span className="normal-case">{email}</span>.
            </p>
          ) : (
            <p>We sent a link to <b className="normal-case">{pending}</b>. Tap it within an hour to confirm (check spam too).</p>
          )}
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            <button type="button" onClick={resend} disabled={busy} className="font-semibold underline underline-offset-2">
              {busy ? <Pending>Sending…</Pending> : email ? "Send the links again" : "Send the link again"}
            </button>
            <button type="button" onClick={cancelPending} disabled={busy} className="font-semibold underline underline-offset-2">
              Cancel change
            </button>
          </div>
          {notice && <p className="mt-1" role="status">{notice}</p>}
          {email && <p className="mt-2 text-xs">Lost access to {email}? Email hello@cricsplit.com and we&apos;ll check and fix it.</p>}
        </div>
      )}

      {waitUntil && canEdit && (
        <p className="mt-2 text-xs text-muted">Changed recently. You can change it again from {when.format(new Date(waitUntil))}.</p>
      )}

      {editing && !fresh && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-muted">
            {email ? "Changing" : "Adding"} your email needs a WhatsApp code first, so nobody who borrows your phone can add theirs.
          </p>
          <ConfirmItsYou phone={phone} title="Confirm it's you" codeLabel="Enter the code to change your email" next="/profile#email" />
          <button type="button" className={ui.buttonSmall} onClick={() => setEditing(false)}>Cancel</button>
        </div>
      )}

      {editing && fresh && (
        <form onSubmit={save} className="mt-3 space-y-2">
          <label htmlFor="new-email" className={ui.label}>{email ? "New email" : "Your email"}</label>
          <input id="new-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
            value={value} onChange={(e) => setValue(e.target.value)} placeholder="you@example.com" className={ui.input} required />
          <p className={ui.hint}>We&apos;ll email you a link to confirm it. Only you can see your email.</p>
          {error && <p className={ui.error} role="alert">{error}</p>}
          <div className="flex gap-2">
            <button className={ui.buttonSmallPrimary} disabled={busy}>{busy ? <Pending>Sending…</Pending> : "Send link"}</button>
            <button type="button" className={ui.buttonSmall} onClick={() => setEditing(false)} disabled={busy}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
