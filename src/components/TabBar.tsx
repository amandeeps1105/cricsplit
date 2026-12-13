"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { HomeIcon, PeopleIcon, PlusIcon, UserIcon, WalletIcon } from "./icons";
import { PageSkeleton } from "./PageSkeleton";

/** Screens without the tab bar: signed-out pages and step-by-step forms with their own bottom button. */
const HIDDEN = [
  /^\/$/, /^\/login/, /^\/bot-check/, /^\/welcome/, /^\/verify-phone/, /^\/privacy/, /^\/terms/, /^\/licences/, /^\/auth\//, /^\/check\//,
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

const TABS = [
  { href: "/dashboard", label: "Home", match: (p: string) => p === "/dashboard",
    icon: <HomeIcon size={23} />, outline: <PageSkeleton /> },
  { href: "/teams", label: "Teams", match: (p: string) => p.startsWith("/teams"),
    icon: <PeopleIcon size={23} />, outline: <PageSkeleton title="Teams" eyebrow="Your squads" hero={false} rows={3} /> },
  { href: "/payments", label: "Payments", match: (p: string) => p.startsWith("/payments"),
    icon: <WalletIcon size={23} />, outline: <PageSkeleton title="Payments" eyebrow="Pay and get paid" /> },
  { href: "/profile", label: "Profile", match: (p: string) => p.startsWith("/profile"),
    icon: <UserIcon size={23} />, outline: <PageSkeleton title="Profile" hero={false} rows={4} /> },
];

/** How long a tab may take before its outline appears (most arrive well within this). */
const OUTLINE_AFTER_MS = 350;

/**
 * After a tab is tapped, the current screen stays until the new one is ready, so
 * quick switches go straight from screen to screen. Only if the new screen takes
 * longer than OUTLINE_AFTER_MS does its outline appear, so a slow tap still shows
 * it was heard.
 */
function useSlowTabOutline(path: string) {
  const [slow, setSlow] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setSlow(null);
  }, [path]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const tapped = (href: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSlow(href), OUTLINE_AFTER_MS);
  };
  return { slow, tapped };
}

/**
 * Whether someone is logged in on this device (read from the login cookie, no
 * network call). False until known, so a cached page never shows the tabs to a
 * visitor who isn't logged in.
 */
function useSignedIn() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const supabase = createClient();
    let live = true;
    supabase.auth.getSession().then(({ data }) => { if (live) setSignedIn(!!data.session); });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => setSignedIn(!!session));
    return () => {
      live = false;
      sub.subscription.unsubscribe();
    };
  }, []);
  return signedIn;
}

/**
 * Bottom navigation on every signed-in screen except step-by-step forms,
 * with a centre "new match" button for captains and treasurers.
 * Never shown to someone who isn't logged in, whatever the page.
 */
export function TabBar() {
  const path = usePathname() ?? "/";
  const signedIn = useSignedIn();
  const hidden = !signedIn || HIDDEN.some((r) => r.test(path));
  const canCreateMatch = useCanCreateMatch(!hidden, path);
  const { slow, tapped } = useSlowTabOutline(path);
  const lens = useLens(path, hidden, canCreateMatch);
  const compact = useCompactOnScroll(path, hidden);
  if (hidden) return null;
  const waiting = slow ? TABS.find((t) => t.href === slow) : undefined;
  const tab = (t: (typeof TABS)[number]) => {
    const on = t.match(path);
    return (
      // The four tabs are prepared in the background, so a tap shows them at once (kept up to 30 s; see next.config).
      <Link key={t.href} href={t.href} prefetch aria-current={on ? "page" : undefined} data-tab={t.href}
        onClick={() => { if (!on) { tapped(t.href); lens.moveTo(t.href); } }}
        className={`relative z-10 flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-[1.25rem] text-[11px] font-semibold capitalize transition active:scale-95 ${on ? "text-ink [&_svg]:stroke-[2.3]" : "text-ink/65"}`}>
        {t.icon}
        <span className="tab-label">{t.label}</span>
      </Link>
    );
  };
  return (
    <>
    {waiting && (
      <div className="fixed inset-0 z-20 overflow-hidden bg-chalk">{waiting.outline}</div>
    )}
    {/* A liquid-glass bar floating just above the bottom edge (and the phone's home bar). Its edges line up
        with the page's cards at every width (owner, 13 Dec 2026): same side margins as ui.page. */}
    <nav aria-label="Main" data-tabbar data-compact={compact.on ? "" : undefined}
      className="fixed inset-x-0 bottom-0 z-30 px-4 sm:px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] pointer-events-none">
      <div ref={lens.bar} onPointerDown={compact.expand} className="glass-bar tabbar-body pointer-events-auto relative mx-auto flex w-full max-w-[30rem] sm:max-w-[29rem] items-center gap-1 rounded-[1.75rem] px-1.5">
        <span aria-hidden className="glass-fill" />
        <span aria-hidden className="glass-rimblur" />
        {/* The bright "lens" behind the selected tab; slides to a tapped tab straight away. */}
        <span aria-hidden data-testid="tab-lens"
          className={`glass-lens pointer-events-none absolute left-0 top-1.5 bottom-1.5 rounded-[1.25rem] ${lens.animate ? "" : "!transition-none"}`}
          style={{ width: lens.pos?.w ?? 0, transform: `translateX(${lens.pos?.x ?? 0}px)`, opacity: lens.pos ? 1 : 0 }} />
        {tab(TABS[0])}
        {tab(TABS[1])}
        {canCreateMatch && (
          <Link href="/new" aria-label="New match"
            className="tab-new relative z-10 mx-1 grid h-[3.25rem] w-[3.25rem] shrink-0 place-items-center rounded-3xl bg-cta text-cta-ink shadow-[0_10px_20px_-10px_rgb(11_15_20/0.7)] transition active:scale-95">
            <PlusIcon size={24} strokeWidth={2.4} />
          </Link>
        )}
        {tab(TABS[2])}
        {tab(TABS[3])}
      </div>
    </nav>
    </>
  );
}

/**
 * Where the lens sits: under the tab for this screen, or under a tab just tapped (before its screen
 * arrives). Hidden on screens that aren't one of the four tabs. Measured from the tabs themselves, so
 * it fits with or without the "new match" button and at any width. No slide on its first showing.
 */
function useLens(path: string, hidden: boolean, canCreateMatch: boolean) {
  const bar = useRef<HTMLDivElement>(null);
  const [tappedHref, setTappedHref] = useState<string | null>(null);
  const [pos, setPos] = useState<{ x: number; w: number } | null>(null);
  const [animate, setAnimate] = useState(false);
  useEffect(() => setTappedHref(null), [path]);
  const target = tappedHref ?? TABS.find((t) => t.match(path))?.href ?? null;

  useLayoutEffect(() => {
    if (hidden) return;
    const measure = () => {
      const el = target ? bar.current?.querySelector<HTMLElement>(`[data-tab="${target}"]`) : null;
      setPos(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [target, hidden, canCreateMatch]);

  // Slide only once the lens has been placed (not from the left edge on first load).
  useEffect(() => {
    if (!pos || animate) return;
    const id = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(id);
  }, [pos, animate]);

  return { bar, pos, animate, moveTo: setTappedHref };
}

/**
 * The bar slims down while you read further down a page and comes back as soon as you scroll back up
 * (owner, 13 Dec 2026; icons only while small). Full again at the top of the page, on another screen,
 * or on a tap. Ignores the iPhone's bounce past the top and bottom and moves under 10px, and never
 * shrinks on a page too short to scroll. Checked at most once per screen refresh.
 */
function useCompactOnScroll(path: string, hidden: boolean) {
  const [on, setOn] = useState(false);
  const onRef = useRef(false);
  const set = (v: boolean) => { if (onRef.current !== v) { onRef.current = v; setOn(v); } };

  useEffect(() => {
    set(false);
    if (hidden) return;
    const STEP = 10;
    let turn = window.scrollY; // where the scroll last changed direction
    let frame = 0;
    const check = () => {
      frame = 0;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max < 80 || y <= 8) { set(false); turn = Math.max(0, y); return; }
      if (y < 0 || y > max) return; // the bounce past either end
      if (onRef.current) {
        if (y > turn) turn = y;                       // still going down: keep small
        else if (turn - y > STEP) { set(false); turn = y; }
      } else {
        if (y < turn) turn = y;                       // still going up: keep full
        else if (y - turn > STEP) { set(true); turn = y; }
      }
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); if (frame) cancelAnimationFrame(frame); };
  }, [path, hidden]);

  return { on, expand: () => set(false) };
}
