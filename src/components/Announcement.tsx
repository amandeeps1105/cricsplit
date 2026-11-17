"use client";

import { useEffect, useState } from "react";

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
    <aside aria-label="Announcement"
      className={`relative rounded-2xl border border-gold-line bg-gold-soft px-4 py-3.5 pr-11 text-gold-ink ${className}`}>
      <p className="font-bold">{data.title}</p>
      <p className="mt-0.5 whitespace-pre-line text-sm leading-relaxed">{data.body}</p>
      <button type="button" onClick={close} aria-label="Close announcement"
        className="absolute right-1.5 top-1.5 grid h-9 w-9 place-items-center rounded-full text-lg leading-none transition hover:bg-black/5">
        ×
      </button>
    </aside>
  );
}
