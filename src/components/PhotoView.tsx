"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./icons";
import { openDialog } from "./openDialog";

/** A photo opened large (owner, 28 Dec 2026). `children`: buttons below it (your own photo: Remove and Change Photo). */
export function PhotoView({ src, name, onClose, children }: { src: string; name: string; onClose: () => void; children?: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { openDialog(dialog.current); }, []);
  return createPortal(
    <dialog ref={dialog} tabIndex={-1} aria-label={`${name}'s photo`} onClose={onClose} data-testid="photo-view"
      onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
      className="m-auto w-[min(92vw,22rem)] bg-transparent p-0 text-white outline-none backdrop:bg-black/80 backdrop:backdrop-blur-sm">
      <div className="flex justify-end pb-2">
        <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="grid size-11 place-items-center rounded-full bg-white/15"><CloseIcon size={20} /></button>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`${name}'s photo`} width={400} height={400} className="aspect-square w-full rounded-[1.75rem] bg-white/10 object-cover" />
      <p className="mt-3.5 break-words text-center text-xl font-semibold">{name}</p>
      {children && <div className="mt-3.5 grid grid-cols-2 gap-2.5">{children}</div>}
    </dialog>,
    document.body,
  );
}
