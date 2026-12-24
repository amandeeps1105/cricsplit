"use client";

import { useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { PlusIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { adminSetDefaultTeamMax } from "@/lib/actions/admin";

/** Players allowed per team (owner, 20 Dec 2026): the usual limit, for every team without its own. Nothing changes until Save. */
export function TeamLimit({ max }: { max: number }) {
  const [value, setValue] = useState(String(max));
  const step = (by: number) => setValue((v) => String(Math.min(500, Math.max(2, (Number.parseInt(v, 10) || max) + by))));
  const round = "grid h-[3.25rem] w-[3.25rem] shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--color-ink)_8%,transparent)] transition active:scale-95";
  return (
    <ActionForm action={adminSetDefaultTeamMax} className={`${ui.card} space-y-3 p-[1.125rem]`} success="Limit saved." floating keep>
      <div className="flex items-center justify-between gap-3">
        <button type="button" aria-label="Fewer" onClick={() => step(-1)} className={round}><span aria-hidden className="h-0.5 w-4 rounded bg-current" /></button>
        <input id="team-max" name="max" aria-label="Players allowed per team" inputMode="numeric" maxLength={3} required value={value}
          onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
          className="amount-hero numerals w-28 rounded-2xl border border-transparent bg-transparent text-center text-[2.125rem] font-light outline-none focus:border-ink" />
        <button type="button" aria-label="More" onClick={() => step(1)} className={round}><PlusIcon size={20} /></button>
      </div>
      <p className="text-sm text-muted">
        For every team without its own limit, and for requests to start a team. Lower it and nobody is removed: bigger teams just can&apos;t add more.
      </p>
      <SubmitButton className={value === String(max) ? ui.buttonGhost : ui.button} pending="Saving…">Save</SubmitButton>
    </ActionForm>
  );
}
