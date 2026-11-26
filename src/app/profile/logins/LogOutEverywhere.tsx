"use client";

import { useState } from "react";
import { ui } from "@/components/ui";
import { logOutEverywhere } from "@/lib/actions/sessions";

/** Ends every login of the account, after a second tap. */
export function LogOutEverywhere() {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setError(null);
    const r = await logOutEverywhere();   // redirects to the login page when it works
    setBusy(false);
    if (r?.error) setError(r.error);
  }

  return (
    <div className={`${ui.card} space-y-3 p-4`}>
      <p className="font-bold">Log out everywhere</p>
      <p className="text-sm text-muted">
        Ends every login to your account: the app and every browser, this one too. Use it if you see a login you don&apos;t
        recognise, then email us.
      </p>
      {error && <p className={ui.error} role="alert">{error}</p>}
      {!sure ? (
        <button type="button" onClick={() => setSure(true)} className={ui.buttonGhost}>Log out everywhere</button>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={() => setSure(false)} disabled={busy} className={ui.buttonGhost}>Cancel</button>
          <button type="button" onClick={go} disabled={busy} className={ui.buttonDanger}>
            {busy ? "Logging out…" : "Yes, log out everywhere"}
          </button>
        </div>
      )}
    </div>
  );
}
