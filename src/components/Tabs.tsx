"use client";

import { useEffect, useRef, useState } from "react";
import { openFold } from "./Fold";
import { GlassTabs } from "./GlassTabs";
import { GroundSheet } from "./Ground";
import { PageMain, Steady } from "./Steady";

export type TabItem = { id: string; label: string; count?: number; content: React.ReactNode };

/**
 * Tabs: one section at a time, switched by sliding glass tabs that stay at the top while you scroll.
 * The open tab is kept in the address (#dues), so Back and shared links return to it.
 * Keyboard: arrow keys move between tabs.
 * `initial`: open this one first (the address still wins). `onPhoto`: the tabs stand on the photo and the sections on the
 * sheet below it (inside <Ground>, whose top leaves 4.375rem free for them); `before` and `after` go around the sections.
 */
export function Tabs({ items, label, initial, onPhoto = false, before, after }: {
  items: TabItem[]; label: string; initial?: string; onPhoto?: boolean; before?: React.ReactNode; after?: React.ReactNode;
}) {
  const [picked, setActive] = useState(initial ?? items[0]?.id);
  // A tab can go away while it's open (a match reopened): the first one shows then.
  const active = items.some((t) => t.id === picked) ? picked : items[0]?.id;

  const followed = useRef<string | null>(null);
  useEffect(() => {
    const fromHash = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      if (items.some((t) => t.id === h)) return setActive(h);
      // Something inside a tab (Help: one question): its tab opens, then the question. Once, not after every refresh.
      const el = h && followed.current !== h ? document.getElementById(h) : null;
      const tab = el?.closest("[role=tabpanel]")?.id.replace(/^panel-/, "");
      if (!el || !tab) return;
      followed.current = h;
      // Next only knows addresses it's told about: without this, the next save would bring back the tab before the link.
      history.replaceState(null, "", location.href);
      setActive(tab);
      requestAnimationFrame(() => openFold(el));
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [items]);

  function pick(id: string) {
    followed.current = null; // the same link can open its tab again later
    setActive(id);
    history.replaceState(null, "", `${location.pathname}${location.search}#${id}`);
  }

  const sticky = "sticky top-[max(0.75rem,env(safe-area-inset-top))] z-20";
  const bar = (className: string) => <GlassTabs label={label} value={active} onPick={pick} options={items} className={`${sticky} ${className}`} />;
  const panels = items.map((t) => (
    <section key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== active}>
      <Steady>{t.content}</Steady>
    </section>
  ));
  if (onPhoto) {
    return (
      <>
        {bar("ground-tabs")}
        <GroundSheet>
          <PageMain className="mx-auto w-full max-w-lg px-4 sm:px-6">{before}{panels}{after}</PageMain>
        </GroundSheet>
      </>
    );
  }
  return <>{before}{bar("mb-4")}{panels}{after}</>;
}
