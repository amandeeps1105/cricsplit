"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PlusIcon } from "./icons";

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

/** Bottom navigation, with a centre "new match" button for captains and treasurers. */
export function TabBar({ canCreateMatch = false }: { canCreateMatch?: boolean }) {
  const path = usePathname();
  const tab = (t: (typeof TABS)[number]) => {
    const on = t.match(path);
    return (
      <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
        className={`flex flex-1 flex-col items-center gap-1 py-1 text-[11px] font-bold capitalize transition active:scale-95 ${on ? "text-turf-deep" : "text-[#9aa9a0]"}`}>
        {t.icon}
        {t.label}
      </Link>
    );
  };
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 bg-white/95 shadow-[0_-8px_24px_-16px_rgb(0_0_0/0.3)] backdrop-blur-md">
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
