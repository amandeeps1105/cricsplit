"use client";

import { useEffect, useRef } from "react";
import { MoreIcon } from "./icons";
import { Steady } from "./Steady";

const lock = (on: boolean) => { document.documentElement.style.overflow = on ? "hidden" : ""; };

/** The "…" at the top of a screen: its less-used links, in a sheet from the bottom. Tapping a link closes it. */
export function MoreMenu({ title, children }: { title: string; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => () => lock(false), []);
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label="More" className="sky-btn"
        onClick={() => { dialog.current?.showModal(); lock(true); }}>
        <MoreIcon size={22} />
      </button>
      <dialog ref={dialog} aria-label={title} onClose={() => lock(false)}
        onClick={(e) => { if (e.target === dialog.current || (e.target as HTMLElement).closest("a")) dialog.current?.close(); }}
        className="sheet mx-auto mb-0 mt-auto max-h-[88dvh] w-full max-w-[30rem] overflow-y-auto overscroll-contain rounded-t-[1.75rem] bg-card p-0 text-left text-ink backdrop:bg-black/50 sm:mb-auto sm:rounded-[1.75rem]">
        <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5">
          <p className="break-words px-1.5 pb-2 text-xl font-[550] tracking-[-0.02em]">{title}</p>
          <div><Steady>{children}</Steady></div>
          <button type="button" onClick={() => dialog.current?.close()} className="mt-3 min-h-12 w-full rounded-full border border-line text-[15px] font-semibold">Close</button>
        </div>
      </dialog>
    </>
  );
}
