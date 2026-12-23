"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Liquid glass that bends the page behind its edges, where the browser can do it (Chrome-type browsers).
 * iPhone and the rest keep the frosted glass from globals.css, and "Reduce transparency" gets a solid surface.
 * The filter is drawn once per size and strength, shared by every piece of glass that size, never per frame.
 */
const FILTERS = "cs-glass-filters";
const SVG = "http://www.w3.org/2000/svg";

const canBend = () => /Chrome\//.test(navigator.userAgent) && !matchMedia("(prefers-reduced-transparency: reduce)").matches;

/** The picture that tells the filter which way each point near the edge bends. */
function bendMap(w: number, h: number): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const image = ctx.createImageData(w, h);
  const r = h / 2;
  const edge = Math.min(20, h * 0.36);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - Math.max(r, Math.min(w - r, x + 0.5));
      const dy = y + 0.5 - r;
      const q = Math.hypot(dx, dy) || 1;
      const t = Math.max(0, 1 - (r - q) / edge);
      const m = q <= r ? t * t * t : 0;
      const i = (y * w + x) * 4;
      image.data[i] = 128 - (dx / q) * m * 127;
      image.data[i + 1] = 128 - (dy / q) * m * 127;
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

function filterFor(w: number, h: number, strong: boolean): string | null {
  const id = `cs-glass-${w}x${h}${strong ? "s" : ""}`;
  if (document.getElementById(id)) return id;
  const map = bendMap(w, h);
  if (!map) return null;
  let defs = document.getElementById(FILTERS);
  if (!defs) {
    defs = document.createElementNS(SVG, "svg") as unknown as HTMLElement;
    defs.id = FILTERS;
    defs.setAttribute("aria-hidden", "true");
    defs.setAttribute("style", "position:absolute;width:0;height:0");
    document.body.appendChild(defs);
  }
  const make = (name: string, attrs: Record<string, string | number>) => {
    const el = document.createElementNS(SVG, name);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };
  const filter = make("filter", { id, x: 0, y: 0, width: "100%", height: "100%", "color-interpolation-filters": "sRGB" });
  filter.append(
    make("feImage", { href: map, x: 0, y: 0, width: w, height: h, result: "m" }),
    make("feGaussianBlur", { in: "SourceGraphic", stdDeviation: strong ? 5 : 2.2, result: "s" }),
    make("feDisplacementMap", { in: "s", in2: "m", scale: Math.min(62, h), xChannelSelector: "R", yChannelSelector: "G" }),
  );
  defs.appendChild(filter);
  return id;
}

/** Gives an element (already styled with .glass) the bending edge. `on`: false while it isn't on the page. */
export function useBendingGlass(ref: RefObject<HTMLElement | null>, { strong = true, on = true }: { strong?: boolean; on?: boolean } = {}) {
  useEffect(() => {
    const el = ref.current;
    if (!on || !el || !canBend()) return;
    let timer: ReturnType<typeof setTimeout>;
    const draw = () => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      if (!w || !h) return;
      const id = filterFor(w, h, strong);
      if (id) el.style.backdropFilter = `url(#${id}) saturate(1.7) brightness(1.06)`;
    };
    // Once the size has settled (the bar slims with a short movement), and after the page itself is on screen.
    const watch = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(draw, 300); });
    watch.observe(el);
    return () => { clearTimeout(timer); watch.disconnect(); el.style.backdropFilter = ""; };
  }, [ref, strong, on]);
}

/**
 * Lets a finger slide the lens between choices. A plain tap is left alone (the button or link handles it), and so is
 * scrolling the page up or down. `items` are the choices, left to right; `pick` runs when the finger lifts over one.
 */
export function useLensDrag({ box, items, pick, on = true }: {
  box: RefObject<HTMLElement | null>;
  items: () => HTMLElement[];
  pick: (index: number) => void;
  on?: boolean;
}) {
  const latest = useRef({ items, pick });
  useEffect(() => { latest.current = { items, pick }; });
  useEffect(() => {
    const el = box.current;
    if (!on || !el) return;
    let startX = 0;
    let startY = 0;
    let id: number | null = null;
    let dragging = false;
    let swallow = false;
    const lens = () => el.querySelector<HTMLElement>(".lens");
    const stop = () => {
      id = null;
      dragging = false;
      el.classList.remove("glass-drag");
      lens()?.style.removeProperty("translate");
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      id = e.pointerId; startX = e.clientX; startY = e.clientY; swallow = false;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      if (!dragging) {
        const dx = Math.abs(e.clientX - startX);
        if (dx < 8 || dx < Math.abs(e.clientY - startY)) return;
        dragging = true;
        el.setPointerCapture(e.pointerId);
        el.classList.add("glass-drag");
      }
      const l = lens();
      const list = latest.current.items();
      if (!l || !list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      const at = new DOMMatrixReadOnly(l.style.transform).m41;
      const want = Math.max(first.offsetLeft, Math.min(last.offsetLeft + last.offsetWidth - l.offsetWidth,
        e.clientX - el.getBoundingClientRect().left - l.offsetWidth / 2));
      l.style.translate = `${want - at}px 0`;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      if (dragging) {
        swallow = true;
        const list = latest.current.items();
        const gap = (i: number) => {
          const r = list[i].getBoundingClientRect();
          return Math.abs(e.clientX - (r.left + r.width / 2));
        };
        let best = 0;
        list.forEach((_, i) => { if (gap(i) < gap(best)) best = i; });
        // After the browser's own click (swallowed below), so a pick that clicks a link isn't swallowed too.
        setTimeout(() => { swallow = false; if (list.length) latest.current.pick(best); }, 0);
      }
      stop();
    };
    // The click that follows a drag isn't a tap.
    const click = (e: MouseEvent) => { if (swallow) { e.preventDefault(); e.stopPropagation(); swallow = false; } };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", stop);
    el.addEventListener("click", click, true);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", stop);
      el.removeEventListener("click", click, true);
    };
  }, [box, on]);
}
