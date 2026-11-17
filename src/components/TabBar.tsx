"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PlusIcon } from "./icons";

/** Screens without the tab bar: signed-out pages and step-by-step forms with their own bottom button. */
const HIDDEN = [
  /^\/$/, /^\/login/, /^\/welcome/, /^\/verify-phone/, /^\/privacy/, /^\/terms/, /^\/auth\//, /^\/check\//,
  /^\/teams\/new$/, /^\/teams\/[^/]+\/matches\/new$/, /^\/matches\/[^/]+\/(edit|expenses)/,
];

/**
 * Whether to show the "new match" button: only for captains and treasurers.
 * Checked when the app opens, and again on later screens until it's true
 * (so it appears right after someone creates their first team).
 */
function useCanCreateMatch(enabled: boolean, path: string) {
  const [can, setCan] = useState(false);
  useEffect(() => {
    if (!enabled || can) return;
    let live = true;
    const supabase = createClient();
    (async () => {
      const [{ data: me }, { data: teams }] = await Promise.all([
        supabase.rpc("me"),
        supabase.from("teams").select("captain_id, treasurer_id").is("closed_at", null),
      ]);
      const yes = !!me && ((teams ?? []) as { captain_id: string; treasurer_id: string | null }[])
        .some((t) => t.captain_id === me || t.treasurer_id === me);
      if (live) setCan(yes);
    })();
    return () => {
      live = false;
    };
  }, [enabled, can, path]);
  return can;
}

function Icon({ d }: { d: React.ReactNode }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {d}
    </svg>
  );
}

const TABS = [
  { href: "/dashboard", label: "Home", match: (p: string) => p === "/dashboard",
    icon: <Icon d={<path d="M4 10.5L12 4l8 6.5V20a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z" />} /> },
  { href: "/teams", label: "Teams", match: (p: string) => p.startsWith("/teams"),
    icon: <Icon d={<><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><circle cx="17" cy="9" r="2.5" /><path d="M16.5 14.2c2.6.3 4.5 2.6 4.5 5.8" /></>} /> },
  { href: "/payments", label: "Payments", match: (p: string) => p.startsWith("/payments"),
    icon: <Icon d={<><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 10h18M7 15h4" /></>} /> },
  { href: "/profile", label: "Profile", match: (p: string) => p.startsWith("/profile"),
    icon: <Icon d={<><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20.5c.8-3.8 3.9-6 7.5-6s6.7 2.2 7.5 6" /></>} /> },
];

/**
 * Bottom navigation on every signed-in screen except step-by-step forms,
 * with a centre "new match" button for captains and treasurers.
 */
export function TabBar() {
  const path = usePathname() ?? "/";
  const hidden = HIDDEN.some((r) => r.test(path));
  const canCreateMatch = useCanCreateMatch(!hidden, path);
  if (hidden) return null;
  const tab = (t: (typeof TABS)[number]) => {
    const on = t.match(path);
    return (
      // The four tabs are prepared in the background, so a tap shows them at once (kept up to 30 s; see next.config).
      <Link key={t.href} href={t.href} prefetch aria-current={on ? "page" : undefined}
        className={`flex flex-1 flex-col items-center gap-1 py-1 text-[11px] font-bold capitalize transition active:scale-95 ${on ? "text-pitch" : "text-faint"}`}>
        {t.icon}
        {t.label}
      </Link>
    );
  };
  return (
    <nav aria-label="Main" data-tabbar className="fixed inset-x-0 bottom-0 z-30 bg-card/95 shadow-[0_-8px_24px_-16px_rgb(0_0_0/0.3)] backdrop-blur-md">
      <div className="relative mx-auto flex w-full max-w-lg items-end px-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2.5">
        {tab(TABS[0])}
        {tab(TABS[1])}
        {canCreateMatch && (
          <div className="flex flex-1 justify-center">
            <Link href="/new" aria-label="New match"
              className="-mt-9 grid h-[60px] w-[60px] place-items-center rounded-full border-[5px] border-chalk bg-ball text-white shadow-[0_12px_24px_-8px_rgb(226_59_46/0.8)] transition active:scale-95">
              <PlusIcon size={26} strokeWidth={2.6} />
            </Link>
          </div>
        )}
        {tab(TABS[2])}
        {tab(TABS[3])}
      </div>
    </nav>
  );
}
