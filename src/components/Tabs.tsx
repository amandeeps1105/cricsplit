"use client";

import { useEffect, useRef, useState } from "react";

export type TabItem = { id: string; label: string; count?: number; content: React.ReactNode };

/**
 * Tabs: one section at a time, switched by a segmented control that stays at the top while you scroll.
 * The open tab is kept in the address (#dues), so Back and shared links return to it.
 * Keyboard: arrow keys move between tabs.
 */
export function Tabs({ items, label }: { items: TabItem[]; label: string }) {
  const [active, setActive] = useState(items[0]?.id);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const fromHash = () => {
      const h = location.hash.slice(1);
      if (items.some((t) => t.id === h)) setActive(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [items]);

  function pick(id: string, focus = false) {
    setActive(id);
    history.replaceState(null, "", `${location.pathname}${location.search}#${id}`);
    if (focus) buttons.current[items.findIndex((t) => t.id === id)]?.focus();
  }

  function onKey(e: React.KeyboardEvent, i: number) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    pick(items[(i + step + items.length) % items.length].id, true);
  }

  return (
    <>
      <div role="tablist" aria-label={label}
        className="sticky top-[max(0.5rem,env(safe-area-inset-top))] z-20 mt-6 flex gap-1 rounded-2xl bg-wash/90 p-1 backdrop-blur-md">
        {items.map((t, i) => {
          const on = t.id === active;
          return (
            <button key={t.id} ref={(el) => { buttons.current[i] = el; }} type="button" role="tab" id={`tab-${t.id}`}
              aria-selected={on} aria-controls={`panel-${t.id}`} tabIndex={on ? 0 : -1}
              onClick={() => pick(t.id)} onKeyDown={(e) => onKey(e, i)}
              className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold capitalize transition ${
                on ? "bg-card text-ink shadow-[0_2px_8px_-4px_rgb(11_15_20/0.45)]" : "text-muted hover:text-ink"}`}>
              {t.label}
              {t.count !== undefined && <span className="label-mono text-[10px] opacity-80">{t.count}</span>}
            </button>
          );
        })}
      </div>
      {items.map((t) => (
        <section key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== active}>
          {t.content}
        </section>
      ))}
    </>
  );
}
