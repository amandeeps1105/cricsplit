"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { ChevronIcon, PeopleIcon, PlusIcon, RefreshIcon } from "./icons";
import { TeamBadge } from "./kit";

/** Where each way to start a match goes. Null: not possible for this person, so not shown. */
export interface NewMatchWays { create: string; repeat: string | null; ask: string | null }

const OPEN = "cs:new-match";
/** The page behind doesn't scroll while the menu is open. */
const lock = (on: boolean) => { document.documentElement.style.overflow = on ? "hidden" : ""; };

/**
 * "New match" (owner, 20 Dec 2026): one button, and a menu from the bottom of the screen with the ways to start a match,
 * instead of a card for each. Used by the team page's shortcut and the + in the bottom bar; Home's shortcut opens the +'s
 * menu. With only one way, callers show a plain link instead.
 */
export function NewMatchMenu({ ways, team, label, shared = false, className, children }: {
  ways: NewMatchWays;
  /** Shown at the top, where the page itself doesn't say which team this is for. Null: he picks the team next. */
  team?: { name: string; logo_url: string | null } | null;
  label?: string;
  /** Also opens for Home's shortcut. */
  shared?: boolean;
  className: string; children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const open = useCallback(() => { if (!dialog.current?.open) dialog.current?.showModal(); lock(true); }, []);
  const close = () => dialog.current?.close();
  // Leaving the page with the menu open must not leave the next page stuck.
  useEffect(() => () => lock(false), []);
  useEffect(() => {
    if (!shared) return;
    const onOpen = (e: Event) => { e.preventDefault(); open(); };
    window.addEventListener(OPEN, onOpen);
    return () => window.removeEventListener(OPEN, onOpen);
  }, [shared, open]);

  const options = [
    { href: ways.create, title: "New match", hint: "Pick who played, then add the costs", icon: <PlusIcon size={21} /> },
    { href: ways.repeat, title: "Repeat last match", hint: "Same players, ground and shared costs", icon: <RefreshIcon size={21} /> },
    { href: ways.ask, title: "Ask who's playing", hint: "Players reply In, Maybe or Out", icon: <PeopleIcon size={21} /> },
  ].filter((o): o is typeof o & { href: string } => !!o.href);

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={label} className={`${className} normal-case`} onClick={open}>
        {children}
      </button>
      <dialog ref={dialog} aria-label="Start a match" onClose={() => lock(false)}
        onClick={(e) => { if (e.target === dialog.current) close(); }}
        className="sheet mx-auto mb-0 mt-auto max-h-[88dvh] w-full max-w-[30rem] overflow-y-auto rounded-t-[1.75rem] bg-card p-0 text-left text-ink backdrop:bg-black/50 sm:mb-auto sm:rounded-[1.75rem]">
        <div className="px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <span aria-hidden className="mx-auto mb-2 block h-1 w-10 rounded-full bg-line sm:hidden" />
          {team && (
            <p className="flex items-center gap-2.5 border-b border-line px-2.5 pb-3 pt-1 text-sm font-semibold">
              <TeamBadge name={team.name} logoUrl={team.logo_url} size={28} /><span className="min-w-0 break-words">{team.name}</span>
            </p>
          )}
          {team === null && <p className="border-b border-line px-2.5 pb-3 pt-1 text-sm text-muted">You&apos;ll pick the team next.</p>}
          <ul className="mt-1">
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

/** Home's "New match" shortcut: opens the + button's menu, or (only one way, or the bar isn't ready yet) goes to /new. */
export function NewMatchShortcut({ className, children }: { className: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <button type="button" className={`${className} normal-case`}
      onClick={() => { if (window.dispatchEvent(new Event(OPEN, { cancelable: true }))) router.push("/new"); }}>
      {children}
    </button>
  );
}
