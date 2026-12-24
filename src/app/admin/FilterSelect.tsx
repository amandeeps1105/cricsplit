"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ui } from "@/components/ui";

/** A dropdown filter: picking one opens the same page with it (each choice carries its own address). */
export function FilterSelect({ label, active, options }: { label: string; active: string; options: { value: string; label: string; href: string }[] }) {
  const router = useRouter();
  const [loading, start] = useTransition();
  return (
    <select key={active} aria-label={label} defaultValue={active} aria-busy={loading} className={`${ui.select} min-w-0`}
      onChange={(e) => { const o = options.find((x) => x.value === e.target.value); if (o) start(() => router.push(o.href)); }}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
