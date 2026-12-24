"use client";

import { openDialog } from "@/components/openDialog";
import { useEffect, useRef } from "react";
import { ui } from "@/components/ui";

const lock = (on: boolean) => { document.documentElement.style.overflow = on ? "hidden" : ""; };

/**
 * A player's row: tap it for everything the admin can do with him, in a sheet from the bottom. A link closes it, and so
 * does a finished save (its message shows at the top of the page). An error stays in the sheet, under its button.
 */
export function PlayerSheet({ name, row, children }: { name: string; row: React.ReactNode; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const done = () => dialog.current?.close();
    window.addEventListener("cs-toast", done);
    return () => { window.removeEventListener("cs-toast", done); lock(false); };
  }, []);
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={`Manage ${name}`} onClick={() => { openDialog(dialog.current); lock(true); }}
        className="absolute inset-0 rounded-[1.25rem]" />
      {row}
      <dialog ref={dialog} tabIndex={-1} aria-label={name} onClose={() => lock(false)}
        onClick={(e) => { if (e.target === dialog.current || (e.target as HTMLElement).closest("a")) dialog.current?.close(); }}
        className="sheet mx-auto mb-0 mt-auto max-h-[88dvh] w-full max-w-[30rem] overflow-y-auto overscroll-contain rounded-t-[1.75rem] bg-card p-0 outline-none text-left text-ink backdrop:bg-black/50 sm:mb-auto sm:rounded-[1.75rem]">
        <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5">
          {children}
          <button type="button" onClick={() => dialog.current?.close()} className={`${ui.buttonGhost} mt-4 !min-h-12 !text-[15px]`}>Close</button>
        </div>
      </dialog>
    </>
  );
}
