"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { MoreIcon } from "@/components/icons";
import { useDismiss } from "@/components/useDismiss";

/** One line in a player's ⋮ menu (buttons, links and the confirm buttons inside it). */
export const MENU_ITEM =
  "flex min-h-11 w-full items-center rounded-xl px-3 py-2 text-left text-sm font-semibold text-ink transition hover:bg-wash " +
  "focus-visible:outline-2 focus-visible:outline-outfield disabled:opacity-60";
export const MENU_ITEM_DANGER = MENU_ITEM.replace("text-ink", "text-ball");

/** Room kept free for the tab bar on a phone. */
const BAR = 88;

/**
 * The ⋮ on a player's card: the captain's actions (treasurer, captain, remove) and Report.
 * The panel stays mounted while closed, so a form inside keeps working after the menu shuts.
 */
export function RowMenu({ name, children }: { name: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panel = useId();
  // Opens upwards when the bottom of the screen (and the bar there) would hide part of it and it fits above.
  const box = useRef<HTMLDivElement>(null);
  const [up, setUp] = useState(false);
  useLayoutEffect(() => {
    if (!open || !box.current || !ref.current) return;
    const button = ref.current.getBoundingClientRect(), height = box.current.offsetHeight;
    setUp(button.bottom + 4 + height > window.innerHeight - BAR && button.top - 4 - height > 12);
  }, [open]);
  useDismiss(open, () => setOpen(false), ref);
  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" aria-label={`More options for ${name}`} aria-expanded={open} aria-controls={panel}
        onClick={() => setOpen((o) => !o)}
        className="grid -mr-1.5 h-10 w-10 place-items-center rounded-full text-muted transition hover:bg-wash hover:text-ink focus-visible:outline-2 focus-visible:outline-outfield">
        <MoreIcon size={22} />
      </button>
      <div id={panel} ref={box} hidden={!open}
        className={`absolute right-0 ${up ? "bottom-full mb-1" : "top-full mt-1"} z-50 w-[min(16rem,calc(100vw-3rem))] space-y-0.5 rounded-3xl border border-line bg-card p-2 shadow-[0_12px_30px_-12px_rgb(16_24_40/0.45)]`}>
        {children}
      </div>
    </div>
  );
}
