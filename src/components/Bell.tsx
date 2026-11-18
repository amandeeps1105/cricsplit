"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BellIcon, CloseIcon, MegaphoneIcon } from "./icons";

export type BellItem = { id: string; title: string; body: string; created_at: string; showing: boolean };

const SEEN = "cs-bell-seen"; // newest announcement time this phone has opened the bell for

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(iso));

/**
 * The bell on Home. For now it lists the admin's announcements (newest first); a dot shows
 * when there's one this phone hasn't opened the bell for yet. Later, other notifications can
 * be added to the same list.
 */
export function Bell({ items }: { items: BellItem[] }) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(false);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const newest = items[0]?.created_at ?? null;

  useEffect(() => {
    if (!newest) return;
    let seen: string | null = null;
    try { seen = localStorage.getItem(SEEN); } catch { /* private window: show the dot */ }
    setUnread(!seen || Date.parse(newest) > Date.parse(seen));
  }, [newest]);

  useEffect(() => {
    if (!open) return;
    const back = opener.current;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      back?.focus();
    };
  }, [open]);

  function show() {
    setOpen(true);
    setUnread(false);
    if (newest) try { localStorage.setItem(SEEN, newest); } catch { /* fine */ }
  }

  return (
    <>
      <button ref={opener} type="button" onClick={show} className="sky-btn relative"
        aria-label={unread ? "Notifications, new" : "Notifications"} aria-haspopup="dialog">
        <BellIcon size={21} />
        {unread && <span aria-hidden className="absolute right-[0.7rem] top-[0.65rem] h-2 w-2 rounded-full bg-ball ring-2 ring-card" />}
      </button>
      {open && createPortal((
        <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center" role="presentation">
          <button type="button" aria-label="Close notifications" tabIndex={-1} onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px] motion-safe:animate-[fade_200ms_ease-out]" />
          <section role="dialog" aria-modal="true" aria-labelledby="bell-title"
            className="relative max-h-[80dvh] w-full max-w-lg overflow-y-auto rounded-t-[1.75rem] bg-card px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl sm:rounded-[1.75rem] motion-safe:animate-rise">
            <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-line" />
            <div className="flex items-center justify-between">
              <h2 id="bell-title" className="font-display text-xl font-semibold">Notifications</h2>
              <button ref={closeBtn} type="button" onClick={() => setOpen(false)} aria-label="Close"
                className="grid h-10 w-10 place-items-center rounded-full bg-wash text-ink transition active:scale-95">
                <CloseIcon size={18} />
              </button>
            </div>
            {items.length === 0 ? (
              <div className="py-10 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-wash text-muted"><BellIcon size={22} /></span>
                <p className="mt-3 font-semibold">Nothing new</p>
                <p className="mt-1 text-sm text-muted">Announcements from CricSplit show up here.</p>
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {items.map((a) => (
                  <li key={a.id} className="flex gap-3 py-3.5">
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${a.showing ? "bg-gold-soft text-gold-ink" : "bg-wash text-muted"}`}>
                      <MegaphoneIcon size={19} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="font-semibold">{a.title}</p>
                        <span className="label-mono shrink-0 text-[10px] text-muted">{a.showing ? "Now" : when(a.created_at)}</span>
                      </div>
                      <p className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-muted">{a.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
), document.body)}
    </>
  );
}
