"use client";

import { useRef, useState } from "react";

/**
 * A list row that can be swiped left to show one action behind it (for example "Remind" on WhatsApp).
 * The same action is always also on the row itself, so swiping is only a shortcut.
 * Vertical scrolling is untouched (touch-action: pan-y).
 */
export function SwipeRow({
  children,
  action,
  className = "",
}: {
  children: React.ReactNode;
  action?: { href: string; label: string; icon?: React.ReactNode };
  className?: string;
}) {
  const WIDTH = 104;
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; locked: boolean | null } | null>(null);

  if (!action) return <li className={className}>{children}</li>;

  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    start.current = { x: e.clientX, y: e.clientY, base: x, locked: null };
  };
  const onMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    // Decide once whether this is a sideways swipe or a scroll.
    if (s.locked === null && Math.abs(dx) + Math.abs(dy) > 8) s.locked = Math.abs(dx) > Math.abs(dy);
    if (!s.locked) return;
    setDragging(true);
    setX(Math.max(-WIDTH - 16, Math.min(0, s.base + dx)));
  };
  const onUp = () => {
    if (start.current?.locked) setX((v) => (v < -WIDTH / 2 ? -WIDTH : 0));
    start.current = null;
    setDragging(false);
  };

  return (
    <li className={`relative overflow-hidden ${className}`}>
      <a href={action.href} target="_blank" rel="noopener noreferrer" tabIndex={x === 0 ? -1 : 0} aria-hidden={x === 0}
        onClick={() => setX(0)}
        className="absolute inset-y-0 right-0 flex items-center justify-center gap-1.5 bg-[#0a7a4d] text-sm font-semibold text-white"
        style={{ width: WIDTH, visibility: x === 0 && !dragging ? "hidden" : undefined }}>
        {action.icon}
        {action.label}
      </a>
      <div
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        className="relative bg-card"
        style={{ transform: `translateX(${x}px)`, transition: dragging ? "none" : "transform 220ms cubic-bezier(.2,.8,.2,1)", touchAction: "pan-y" }}>
        {children}
      </div>
    </li>
  );
}
