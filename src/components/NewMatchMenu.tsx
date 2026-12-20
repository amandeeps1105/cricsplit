"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ChevronIcon, PeopleIcon, PlusIcon, RefreshIcon } from "./icons";

/**
 * The team page's "New match" shortcut (owner, 20 Dec 2026): one button, and a menu from the bottom of the screen with the
 * ways to start a match, instead of a card for each on the page. The page uses a plain link when there is only one way.
 */
export function NewMatchMenu({ teamId, canRepeat, canAsk, className, children }: {
  teamId: string; canRepeat: boolean; canAsk: boolean; className: string; children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lock = (on: boolean) => { document.documentElement.style.overflow = on ? "hidden" : ""; };
  // Leaving the page with the menu open must not leave the next page stuck.
  useEffect(() => () => lock(false), []);
  const close = () => dialog.current?.close();

  const options = [
    { href: `/teams/${teamId}/matches/new`, title: "New match", hint: "Pick who played, then add the costs", icon: <PlusIcon size={21} /> },
    canRepeat && { href: `/teams/${teamId}/matches/new?repeat=1`, title: "Repeat last match", hint: "Same players, ground and shared costs", icon: <RefreshIcon size={21} /> },
    canAsk && { href: `/teams/${teamId}/playing/new`, title: "Ask who's playing", hint: "Players reply In, Maybe or Out", icon: <PeopleIcon size={21} /> },
  ].filter(Boolean) as { href: string; title: string; hint: string; icon: React.ReactNode }[];

  return (
    <>
      <button type="button" aria-haspopup="dialog" className={`${className} normal-case`}
        onClick={() => { dialog.current?.showModal(); lock(true); }}>
        {children}
      </button>
      <dialog ref={dialog} aria-label="Start a match" onClose={() => lock(false)}
        onClick={(e) => { if (e.target === dialog.current) close(); }}
        className="sheet mx-auto mb-0 mt-auto max-h-[88dvh] w-full max-w-[30rem] overflow-y-auto rounded-t-[1.75rem] bg-card p-0 text-left text-ink backdrop:bg-black/50 sm:mb-auto sm:rounded-[1.75rem]">
        <div className="px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <span aria-hidden className="mx-auto mb-2 block h-1 w-10 rounded-full bg-line sm:hidden" />
          <ul>
            {options.map((o) => (
              <li key={o.href}>
                <Link href={o.href} onClick={close}
                  className="flex min-h-16 items-center gap-3.5 rounded-2xl px-2.5 py-2.5 transition hover:bg-wash active:bg-wash">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-wash">{o.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{o.title}</span>
                    <span className="block text-sm text-muted">{o.hint}</span>
                  </span>
                  <ChevronIcon size={18} className="shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
          <button type="button" onClick={close}
            className="mt-2 min-h-12 w-full rounded-2xl border border-line text-sm font-semibold">Close</button>
        </div>
      </dialog>
    </>
  );
}
