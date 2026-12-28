"use client";

import Link from "next/link";
import { PlusIcon } from "./icons";

/**
 * A "+ words" button left of the bell (Teams: "Start a New Team"). Drawn here, from plain words: sent from the server as ready-made
 * pieces, it sometimes made React redraw the page (error #418, see Steady).
 */
export function HeadLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="sky-btn !flex !w-auto items-center gap-1.5 whitespace-nowrap pl-3 pr-4 text-[15px] font-semibold">
      <PlusIcon size={18} />{label}
    </Link>
  );
}
