"use client";

import { useEffect, useState } from "react";
import { CloseIcon, MegaphoneIcon } from "./icons";

export type AnnouncementData = { id: string; title: string; body: string };

const KEY = "cs-announcement-closed";

/**
 * The admin's announcement, on the landing page and players' Home. Closing it
 * hides that one on this phone; a new announcement shows again.
 * Appears once the page has loaded, so a closed one never flashes.
 */
export function Announcement({ data, className = "" }: { data: AnnouncementData | null; className?: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!data) return;
    let closed: string | null = null;
    try { closed = localStorage.getItem(KEY); } catch { /* private window: always show */ }
    setShow(closed !== data.id);
  }, [data]);
  if (!data || !show) return null;

  function close() {
    try { localStorage.setItem(KEY, data!.id); } catch { /* fine: it just shows again next time */ }
    setShow(false);
  }

  return (
    <aside aria-label="Announcement" className={className}>
      <AnnouncementBox title={data.title} body={data.body}>
        <button type="button" onClick={close} aria-label="Close announcement"
          className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-full transition hover:bg-black/5">
          <CloseIcon size={17} />
        </button>
      </AnnouncementBox>
    </aside>
  );
}

/** The gold box itself. Admin's preview uses it too, so it looks exactly as players will see it. */
export function AnnouncementBox({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="relative flex gap-3 rounded-3xl border border-gold-line bg-gold-soft p-4 pr-12 text-gold-ink">
      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-card/70"><MegaphoneIcon size={19} /></span>
      <div className="min-w-0">
        <p className="break-words font-semibold">{title}</p>
        <p className="mt-0.5 whitespace-pre-line break-words text-sm leading-relaxed">{body}</p>
      </div>
      {children}
    </div>
  );
}
