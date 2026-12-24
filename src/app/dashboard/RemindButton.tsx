"use client";

import { openDialog } from "@/components/openDialog";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { BendGlass } from "@/components/BendGlass";
import { ChevronIcon } from "@/components/icons";
import { TeamBadge } from "@/components/kit";

export interface RemindTeam { id: string; name: string; logo_url: string | null; owing: number; label?: string }

const players = (n: number) => `${n} player${n === 1 ? "" : "s"} yet to pay`;
const lock = (on: boolean) => { document.documentElement.style.overflow = on ? "hidden" : ""; };

/** "Remind": opens the team's Dues tab, where players are reminded on WhatsApp. With more teams it asks which one first. */
export function RemindButton({ teams, className, glass = false }: { teams: RemindTeam[]; className: string; glass?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => () => lock(false), []);
  const face = <>{glass && <BendGlass className="glass-button rounded-full" />}<span className="relative">Remind</span></>;
  if (teams.length === 1) return <Link href={`/teams/${teams[0].id}#dues`} className={className}>{face}</Link>;
  return (
    <>
      <button type="button" aria-haspopup="dialog" className={className} onClick={() => { openDialog(dialog.current); lock(true); }}>{face}</button>
      <dialog ref={dialog} tabIndex={-1} aria-label="Remind which team?" onClose={() => lock(false)}
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="sheet mx-auto mb-0 mt-auto max-h-[88dvh] w-full max-w-[30rem] overflow-y-auto rounded-t-[1.75rem] bg-card p-0 outline-none text-left text-ink backdrop:bg-black/50 sm:mb-auto sm:rounded-[1.75rem]">
        <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5">
          <p className="px-1.5 pb-2 text-xl font-[550] tracking-[-0.02em]">Remind Which Team?</p>
          <ul className="divide-y divide-line">
            {teams.map((t) => (
              <li key={t.id}>
                <Link href={`/teams/${t.id}#dues`} onClick={() => dialog.current?.close()} className="flex min-h-16 items-center gap-3 px-1.5 py-2.5 active:opacity-70">
                  <TeamBadge name={t.name} logoUrl={t.logo_url} size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-semibold">{t.name}</span>
                    <span className="block text-sm text-muted">{[t.label, players(t.owing)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <ChevronIcon size={18} className="shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => dialog.current?.close()} className="mt-2 min-h-12 w-full rounded-full border border-line text-[15px] font-semibold">Close</button>
        </div>
      </dialog>
    </>
  );
}
