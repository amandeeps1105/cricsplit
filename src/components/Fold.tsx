"use client";

import { useEffect, useRef } from "react";
import { ChevronDownIcon } from "./icons";

/** Opens the section this element is, or is in, and brings it into view. */
export function openFold(el: Element) {
  const fold = el.closest("details");
  if (fold) fold.open = true;
  el.scrollIntoView({ block: "start" });
}

/** For a page of sections: /profile#login opens "Login details" (or the section that holds the thing named in the address). */
export function OpenFromLink() {
  useEffect(() => {
    const open = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const el = id ? document.getElementById(id) : null;
      if (el?.closest("details")) openFold(el);
    };
    open();
    // The same link tapped again (the section was closed meanwhile): the address doesn't change, so nothing else would tell us.
    const again = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href^='#']");
      if (a && a.getAttribute("href") === location.hash) open();
    };
    window.addEventListener("hashchange", open);
    document.addEventListener("click", again);
    return () => { window.removeEventListener("hashchange", open); document.removeEventListener("click", again); };
  }, []);
  return null;
}

/**
 * An open/close section. Opening one colours its heading, turns the arrow, closes the other open one with the same
 * `group`, and slides its heading to the top. Put several inside one card, or one alone in its own card.
 */
export function Fold({ title, hint, icon, group, id, open, testId, bodyClassName = "px-4 pb-4 pt-3.5", children }: {
  title: React.ReactNode;
  /** A short grey line under the title. */
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  /** Sections sharing a group: only one is open at a time. */
  group?: string;
  id?: string;
  open?: boolean;
  testId?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  const tapped = useRef(false);
  return (
    <details name={group} id={id} open={open} data-testid={testId} className="fold scroll-mt-20"
      onToggle={(e) => {
        // Only when the person opened it: a link straight to a question scrolls by itself.
        const opened = e.currentTarget.open && tapped.current;
        tapped.current = false;
        if (!opened) return;
        const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
        e.currentTarget.querySelector("summary")?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
      }}>
      <summary onClick={() => { tapped.current = true; }} className="flex min-h-14 items-center gap-3 px-4 py-3">
        {icon && <span className="icon-tile">{icon}</span>}
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{title}</span>
          {hint && <span className="fold-hint block text-sm text-muted">{hint}</span>}
        </span>
        <span className="fold-arrow"><ChevronDownIcon size={16} /></span>
      </summary>
      <div className={`fold-body ${bodyClassName}`}>{children}</div>
    </details>
  );
}
