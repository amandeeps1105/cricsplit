"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useBendingGlass, useLensDrag } from "./glass";

export type GlassOption = { id: string; label: React.ReactNode; count?: number };

/**
 * Two to four choices as sliding glass: tap one, drag the bright lens, or use the arrow keys.
 * `kind` says what it is to a screen reader: page tabs, one choice of several, or buttons that stay pressed.
 * Longer lists of filters use pills (.pill) instead.
 */
export function GlassTabs({ options, value, onPick, label, kind = "tabs", className = "" }: {
  options: GlassOption[];
  value: string;
  onPick: (id: string) => void;
  label: string;
  kind?: "tabs" | "radio" | "buttons";
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [lens, setLens] = useState<{ x: number; w: number } | null>(null);
  const [slides, setSlides] = useState(false);
  const index = options.findIndex((o) => o.id === value);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const b = buttons.current[index];
      setLens(b?.offsetWidth ? { x: b.offsetLeft, w: b.offsetWidth } : null);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [index, options.length]);
  // It slides from the second move on, not from the left edge when the page opens.
  useEffect(() => {
    if (!lens || slides) return;
    const id = requestAnimationFrame(() => setSlides(true));
    return () => cancelAnimationFrame(id);
  }, [lens, slides]);

  useBendingGlass(box);
  useLensDrag({ box, items: () => buttons.current.filter((b): b is HTMLButtonElement => !!b), pick: (i) => onPick(options[i].id) });

  function onKey(e: React.KeyboardEvent, i: number) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step || kind === "buttons") return;
    e.preventDefault();
    const next = (i + step + options.length) % options.length;
    onPick(options[next].id);
    buttons.current[next]?.focus();
  }

  return (
    <div ref={box} role={kind === "tabs" ? "tablist" : kind === "radio" ? "radiogroup" : "group"} aria-label={label}
      className={`glass glass-strong glass-tabs ${className}`}>
      <span aria-hidden className={`lens ${slides ? "" : "!transition-none"}`}
        style={{ width: lens?.w ?? 0, transform: `translateX(${lens?.x ?? 0}px)`, opacity: lens ? 1 : 0 }} />
      {options.map((o, i) => {
        const on = i === index;
        const says = kind === "tabs"
          ? { role: "tab", id: `tab-${o.id}`, "aria-selected": on, "aria-controls": `panel-${o.id}` }
          : kind === "radio" ? { role: "radio", "aria-checked": on } : { "aria-pressed": on };
        return (
          <button key={o.id} ref={(el) => { buttons.current[i] = el; }} type="button" {...says}
            tabIndex={kind === "buttons" || on ? 0 : -1} onClick={() => onPick(o.id)} onKeyDown={(e) => onKey(e, i)}>
            {o.label}
            {o.count !== undefined && <span className="numerals text-[13px] text-muted">{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
