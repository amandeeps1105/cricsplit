"use client";

import { useEffect, useRef, useState } from "react";
import { glide } from "./SiteNav";

/** The contents list beside Terms and Privacy. It stays in view and marks the section being read. */
export function SiteContents({ items }: { items: { id: string; title: string }[] }) {
  const [now, setNow] = useState(items[0].id);
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    const look = () => {
      let at = items[0].id;
      for (const { id } of items) if ((document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 220) at = id;
      // The last sections may be too short to reach the top.
      if (window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 4) at = items[items.length - 1].id;
      setNow(at);
    };
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, [items]);
  // On a short screen the list scrolls by itself: keep the marked line in sight.
  useEffect(() => {
    const box = list.current, line = box?.querySelector<HTMLElement>("[aria-current]");
    if (!box || !line) return;
    const a = line.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (a.top < b.top || a.bottom > b.bottom - 40) box.scrollTop += a.top - b.top - box.clientHeight / 2;
  }, [now]);
  return (
    <nav className="toc" aria-label="On this page" ref={list}>
      {items.map((s) => (
        <a key={s.id} href={`#${s.id}`} aria-current={s.id === now ? "true" : undefined}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            window.history.replaceState(null, "", `#${s.id}`);
            document.getElementById(s.id)?.scrollIntoView({ behavior: glide() });
          }}>{s.title}</a>
      ))}
    </nav>
  );
}
