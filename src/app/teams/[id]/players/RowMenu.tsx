"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CheckIcon, ClockIcon, MoreIcon } from "@/components/icons";

/** One line in a player's ⋮ menu (buttons, links and the confirm buttons inside it). */
export const MENU_ITEM =
  "flex min-h-11 w-full items-center rounded-xl px-3 py-2 text-left text-sm font-semibold text-ink transition hover:bg-wash " +
  "focus-visible:outline-2 focus-visible:outline-outfield disabled:opacity-60";
export const MENU_ITEM_DANGER = MENU_ITEM.replace("text-ink", "text-ball");

/** Close when tapping elsewhere or pressing Esc. */
function useDismiss(open: boolean, close: () => void, ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open, close, ref]);
}

/**
 * The ⋮ on a player's card: the captain's actions (treasurer, captain, remove) and Report.
 * The panel stays mounted while closed, so a form inside keeps working after the menu shuts.
 */
export function RowMenu({ name, children }: { name: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panel = useId();
  useDismiss(open, () => setOpen(false), ref);
  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" aria-label={`More options for ${name}`} aria-expanded={open} aria-controls={panel}
        onClick={() => setOpen((o) => !o)}
        className="grid h-10 w-10 place-items-center rounded-full text-muted transition hover:bg-wash hover:text-ink focus-visible:outline-2 focus-visible:outline-outfield">
        <MoreIcon size={22} />
      </button>
      <div id={panel} hidden={!open}
        className="absolute right-0 top-full z-50 mt-1 w-[min(16rem,calc(100vw-3rem))] space-y-0.5 rounded-2xl border border-line bg-card p-1.5 shadow-[0_12px_30px_-12px_rgb(16_24_40/0.45)]">
        {children}
      </div>
    </div>
  );
}

/** Tick (registered) or clock (not registered yet) next to a name. Tap it to see what it means.
 *  The note opens under the line it sits in (that line must be `relative`), so it stays on narrow screens. */
export function StatusMark({ registered }: { registered: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const note = useId();
  useDismiss(open, () => setOpen(false), ref);
  const label = registered ? "Registered" : "Not registered yet";
  const meaning = registered ? "Has logged in to CricSplit." : "Hasn't logged in to CricSplit yet.";
  return (
    <span ref={ref} className="inline-flex align-middle">
      <button type="button" aria-expanded={open} aria-controls={note} onClick={() => setOpen((o) => !o)}
        className={`ml-1 grid h-6 w-6 place-items-center rounded-full transition hover:bg-wash focus-visible:outline-2 focus-visible:outline-outfield ${registered ? "text-pitch" : "text-muted"}`}>
        {registered ? <CheckIcon size={18} strokeWidth={2.4} /> : <ClockIcon size={17} />}
        <span className="sr-only">{label}</span>
      </button>
      {open && (
        <span id={note} role="note"
          className="absolute left-0 top-full z-50 mt-1 block w-max max-w-[min(14rem,100%)] rounded-xl border border-line bg-card px-3 py-2 text-xs font-normal text-ink shadow-[0_12px_30px_-12px_rgb(16_24_40/0.45)]">
          <strong className="font-semibold">{label}:</strong> {meaning}
        </span>
      )}
    </span>
  );
}
