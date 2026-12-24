"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CheckIcon, MoreIcon } from "@/components/icons";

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
        className="grid -mr-1.5 h-10 w-10 place-items-center rounded-full text-muted transition hover:bg-wash hover:text-ink focus-visible:outline-2 focus-visible:outline-outfield">
        <MoreIcon size={22} />
      </button>
      <div id={panel} hidden={!open}
        className="absolute right-0 top-full z-50 mt-1 w-[min(16rem,calc(100vw-3rem))] space-y-0.5 rounded-3xl border border-line bg-card p-2 shadow-[0_12px_30px_-12px_rgb(16_24_40/0.45)]">
        {children}
      </div>
    </div>
  );
}

/**
 * Verified (owner, 2 Dec 2026): a green circle with a white tick next to the name of a player who has
 * logged in with his WhatsApp code, which proves the number is his. Nothing for players who haven't:
 * their card has "Invite on WhatsApp" instead. Tap it to see what it means. The note opens under the
 * line it sits in (that line must be `relative`), so it stays on narrow screens.
 */
export function VerifiedBadge() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const note = useId();
  useDismiss(open, () => setOpen(false), ref);
  return (
    <span ref={ref} className="inline-flex align-middle">
      <button type="button" aria-expanded={open} aria-controls={note} onClick={() => setOpen((o) => !o)}
        className="ml-1.5 grid h-6 w-6 place-items-center rounded-full transition hover:bg-wash focus-visible:outline-2 focus-visible:outline-outfield">
        <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-pitch text-white shadow-[0_1px_3px_rgb(10_122_77/0.35)]">
          <CheckIcon size={12} strokeWidth={3.2} />
        </span>
        <span className="sr-only">Verified</span>
      </button>
      {open && (
        <span id={note} role="note"
          className="absolute left-0 top-full z-50 mt-1 block w-max max-w-[min(15rem,100%)] rounded-xl border border-line bg-card px-3 py-2 text-xs font-normal text-ink shadow-[0_12px_30px_-12px_rgb(16_24_40/0.45)]">
          <strong className="font-semibold">Verified:</strong> has logged in with his WhatsApp number.
        </span>
      )}
    </span>
  );
}
