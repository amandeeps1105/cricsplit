"use client";

import { Pending } from "@/components/forms";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ui } from "@/components/ui";
import { toast } from "@/components/Toaster";
import { logOutEverywhere } from "@/lib/actions/sessions";
import { otherLoginsLabel } from "@shared/login";

/**
 * Ends every other login of the account (this one stays), after a second tap. Only shown when
 * there is another login: a newer browser login already ends an older browser login by itself,
 * but not the app's, so this is how to end that one (27 Nov 2026).
 */
export function LogOutEverywhere({ others }: { others: { kind: "app" | "web" | null }[] }) {
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { button, what } = otherLoginsLabel(others);

  async function go() {
    setBusy(true);
    setError(null);
    const r = await logOutEverywhere();
    setBusy(false);
    if (r?.error) { setError(r.error); return; }
    setSure(false);
    toast("Done. You're still logged in here.");
    router.refresh();
  }

  return (
    <div className={`${ui.card} space-y-3 p-[1.125rem]`}>
      <p className="font-semibold">{button}</p>
      <p className="text-sm text-muted">
        Ends {what}. You stay logged in here. Use it if you see a login you don&apos;t recognise, or a phone is lost, then email us.
      </p>
      {error && <p className={ui.error} role="alert">{error}</p>}
      {!sure ? (
        <button type="button" onClick={() => setSure(true)} className={ui.buttonGhost}>{button}</button>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={() => setSure(false)} disabled={busy} className={`${ui.buttonGhost} !w-auto`}>Cancel</button>
          <button type="button" onClick={go} disabled={busy} className={`${ui.buttonDanger} min-h-14 flex-1`}>
            {busy ? <Pending>Logging out…</Pending> : `Yes, ${button.charAt(0).toLowerCase()}${button.slice(1)}`}
          </button>
        </div>
      )}
    </div>
  );
}
