"use client";

import { useEffect, useRef } from "react";

/** Inside a row that scrolls sideways: brings the picked filter into view when the page opens with it. */
export function ShowPicked({ picked }: { picked: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const row = ref.current?.closest<HTMLElement>("[role=group]");
    const pill = row?.querySelector<HTMLElement>("[aria-current=true]");
    if (row && pill) row.scrollLeft = pill.offsetLeft - (row.clientWidth - pill.offsetWidth) / 2;
  }, [picked]);
  return <span ref={ref} hidden />;
}
