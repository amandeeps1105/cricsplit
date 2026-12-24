"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GlassTabs } from "@/components/GlassTabs";

/** A filter with two or three choices, as sliding glass. Each choice carries its own address. */
export function FilterTabs({ label, active, options }: { label: string; active: string; options: { value: string; label: string; href: string }[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState(active);
  const [, start] = useTransition();
  // Back, or a link to another filter: follow the address.
  const [was, setWas] = useState(active);
  if (was !== active) { setWas(active); setPicked(active); }
  return (
    <GlassTabs kind="radio" label={label} value={picked} options={options.map((o) => ({ id: o.value, label: o.label }))}
      onPick={(id) => { const o = options.find((x) => x.value === id); if (!o || id === picked) return; setPicked(id); start(() => router.push(o.href)); }} />
  );
}
