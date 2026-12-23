"use client";

import { useEffect, useState } from "react";
import { GlassTabs } from "./GlassTabs";

export type TabItem = { id: string; label: string; count?: number; content: React.ReactNode };

/**
 * Tabs: one section at a time, switched by sliding glass tabs that stay at the top while you scroll.
 * The open tab is kept in the address (#dues), so Back and shared links return to it.
 * Keyboard: arrow keys move between tabs.
 */
export function Tabs({ items, label }: { items: TabItem[]; label: string }) {
  const [active, setActive] = useState(items[0]?.id);

  useEffect(() => {
    const fromHash = () => {
      const h = location.hash.slice(1);
      if (items.some((t) => t.id === h)) setActive(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [items]);

  function pick(id: string) {
    setActive(id);
    history.replaceState(null, "", `${location.pathname}${location.search}#${id}`);
  }

  return (
    <>
      <GlassTabs label={label} value={active} onPick={pick} options={items}
        className="sticky top-[max(0.75rem,env(safe-area-inset-top))] z-20 mt-6" />
      {items.map((t) => (
        <section key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== active}>
          {t.content}
        </section>
      ))}
    </>
  );
}
