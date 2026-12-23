"use client";

import { useRef } from "react";
import { useBendingGlass } from "./glass";

/** The see-through glass behind a strip or a button (its parent is `relative`); it bends the photo where the browser can. */
export function BendGlass({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useBendingGlass(ref);
  return <span ref={ref} aria-hidden className={`glass absolute inset-0 ${className}`} />;
}
