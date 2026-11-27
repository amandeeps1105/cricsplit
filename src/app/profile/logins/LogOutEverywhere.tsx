"use client";

import { useState } from "react";
import { ui } from "@/components/ui";
import { logOutEverywhere } from "@/lib/actions/sessions";

/** Ends every other login of the account (this one stays), after a second tap. */
export function LogOutEverywhere() {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function go() {
    setBusy(true);
    setError(null);
    setDone(false);
    const r = await logOutEverywhere();
    setBusy(false);
    if (r?.error) setError(r.error);
    else { setDone(true); setSure(false); }
  }

  return (
    <div className={`${ui.card} space-y-3 p-4`}>
      <p className="font-bold">Log out everywhere else</p>
      <p className="text-sm text-muted">
        Ends every other login to your account: the app and other browsers. You stay logged in here. Use it if you see a
        login you don&apos;t recognise, then email us.
      </p>
      {error && <p className={ui.error} role="alert">{error}</p>}
      {done && <p className={ui.success} role="status">Done: every other login has ended. You&apos;re still logged in here.</p>}
      {!sure ? (
        <button type="button" onClick={() => setSure(true)} className={ui.buttonGhost}>Log out everywhere else</button>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={() => setSure(false)} disabled={busy} className={ui.buttonGhost}>Cancel</button>
          <button type="button" onClick={go} disabled={busy} className={ui.buttonDanger}>
            {busy ? "Logging out…" : "Yes, log out everywhere else"}
          </button>
        </div>
      )}
    </div>
  );
}
