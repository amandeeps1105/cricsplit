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
    <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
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
        className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-semibold capitalize transition active:scale-95 ${on ? "text-ink [&_svg]:stroke-[2.3]" : "text-muted"}`}>
        {t.icon}
        {t.label}
        <span aria-hidden className={`h-1 w-1 rounded-full ${on ? "bg-ink" : "bg-transparent"}`} />
      </Link>
    );
  };
  return (
    // A frosted bar floating just above the bottom edge (and the phone's home bar).
    <nav aria-label="Main" data-tabbar
      className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pointer-events-none">
      <div className="pointer-events-auto relative mx-auto flex h-[4.25rem] w-full max-w-lg items-center gap-1 rounded-[1.75rem] border border-card/90 bg-card/85 px-1.5 shadow-[0_20px_40px_-20px_rgb(11_15_20/0.45)] backdrop-blur-xl backdrop-saturate-150">
        {tab(TABS[0])}
        {tab(TABS[1])}
        {canCreateMatch && (
          <Link href="/new" aria-label="New match"
            className="mx-1 grid h-[3.25rem] w-[3.25rem] shrink-0 place-items-center rounded-3xl bg-cta text-cta-ink shadow-[0_10px_20px_-10px_rgb(11_15_20/0.7)] transition active:scale-95">
            <PlusIcon size={24} strokeWidth={2.4} />
          </Link>
        )}
        {tab(TABS[2])}
        {tab(TABS[3])}
      </div>
    </nav>
  );
}
