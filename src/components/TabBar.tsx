"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { HomeIcon, PeopleIcon, PlusIcon, RupeeIcon, UserIcon } from "./icons";
import { useBendingGlass, useLensDrag } from "./glass";
import { NewMatchMenu, type NewMatchWays } from "./NewMatchMenu";
import { HomeSkeleton, PageSkeleton } from "./PageSkeleton";

/** Screens without the tab bar: signed-out pages and step-by-step forms with their own bottom button. */
const HIDDEN = [
  /^\/$/, /^\/login/, /^\/bot-check/, /^\/welcome/, /^\/verify-phone/, /^\/privacy/, /^\/terms/, /^\/licences/, /^\/auth\//, /^\/check\//,
  /^\/teams\/new$/, /^\/teams\/[^/]+\/matches\/new$/, /^\/matches\/[^/]+\/(edit|expenses)/,
];

interface NewMatch { ways: NewMatchWays; team: { name: string; logo_url: string | null } | null }

/**
 * The "new match" button: only for captains and treasurers, and the ways its menu offers (owner, 20 Dec 2026).
 * Checked when the app opens, and again on later screens until he runs a team and it has a match to repeat
 * (so both appear right after his first ones). One team: straight to it. More: /new asks which, after the choice.
 */
function useNewMatch(enabled: boolean, path: string) {
  const [state, setState] = useState<NewMatch | null>(null);
  const done = !!state?.ways.repeat;
  useEffect(() => {
    if (!enabled || done) return;
    let live = true;
    const supabase = createClient();
    (async () => {
      const [{ data: me }, { data: teams }, { data: settings }] = await Promise.all([
        supabase.rpc("me"),
        supabase.from("teams").select("id, name, logo_url, captain_id, treasurer_id, matches(id)").is("closed_at", null)
          .limit(1, { referencedTable: "matches" }),
        supabase.from("app_settings").select("key, on_value").in("key", ["matches_open", "availability_open"]),
      ]);
      type Row = { id: string; name: string; logo_url: string | null; captain_id: string; treasurer_id: string | null; matches: { id: string }[] };
      const managed = ((teams ?? []) as Row[]).filter((t) => !!me && (t.captain_id === me || t.treasurer_id === me));
      if (managed.length === 0) return;
      const on = new Map(((settings ?? []) as { key: string; on_value: boolean }[]).map((s) => [s.key, s.on_value]));
      // While new matches are paused, only the admin may add them: /new says so to everyone else.
      const open = (on.get("matches_open") ?? true) || (await supabase.rpc("is_admin_account")).data === true;
      const one = managed.length === 1 ? managed[0] : null;
      const next: NewMatch = {
        team: one && { name: one.name, logo_url: one.logo_url },
        ways: {
          create: one ? `/teams/${one.id}/matches/new` : "/new",
          repeat: open && managed.some((t) => t.matches.length > 0) ? (one ? `/teams/${one.id}/matches/new?repeat=1` : "/new?do=repeat") : null,
          ask: open && on.get("availability_open") && managed.some((t) => t.captain_id === me) ? "/new?do=ask" : null,
        },
      };
      if (live) setState(next);
    })();
    return () => {
      live = false;
    };
  }, [enabled, done, path]);
  return state;
}

const TABS = [
  { href: "/dashboard", label: "Home", match: (p: string) => p === "/dashboard",
    icon: <HomeIcon size={22} />, outline: <HomeSkeleton /> },
  { href: "/teams", label: "Teams", match: (p: string) => p.startsWith("/teams"),
    icon: <PeopleIcon size={22} />, outline: <PageSkeleton title="Teams" eyebrow="Your squads" hero={false} rows={3} /> },
  { href: "/payments", label: "Payments", match: (p: string) => p.startsWith("/payments"),
    icon: <RupeeIcon size={22} />, outline: <PageSkeleton title="Payments" eyebrow="Pay and get paid" /> },
  { href: "/profile", label: "Profile", match: (p: string) => p.startsWith("/profile"),
    icon: <UserIcon size={22} />, outline: <PageSkeleton title="Profile" hero={false} rows={4} /> },
];

const NEW_BUTTON = "tab-new glass glass-dock pointer-events-auto grid h-16 w-16 shrink-0 place-items-center rounded-full text-ink";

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
 * with a separate round "new match" button on the right for captains and treasurers (owner, 23 Dec 2026).
 * Never shown to someone who isn't logged in, whatever the page.
 */
export function TabBar() {
  const path = usePathname() ?? "/";
  const signedIn = useSignedIn();
  const hidden = !signedIn || HIDDEN.some((r) => r.test(path));
  const newMatch = useNewMatch(!hidden, path);
  const { slow, tapped } = useSlowTabOutline(path);
  const lens = useLens(path, hidden, !!newMatch);
  const compact = useCompactOnScroll(path, hidden);
  useBendingGlass(lens.bar, { on: !hidden });
  // Sliding the lens to another tab opens it, like a tap.
  useLensDrag({ box: lens.bar, on: !hidden, items: () => [...(lens.bar.current?.querySelectorAll<HTMLElement>("[data-tab]") ?? [])],
    pick: (i) => lens.bar.current?.querySelectorAll<HTMLElement>("[data-tab]")[i]?.click() });
  if (hidden) return null;
  const waiting = slow ? TABS.find((t) => t.href === slow) : undefined;
  const tab = (t: (typeof TABS)[number]) => {
    const on = t.match(path);
    return (
      // The four tabs are prepared in the background, so a tap shows them at once (kept up to 30 s; see next.config).
      <Link key={t.href} href={t.href} prefetch draggable={false} aria-current={on ? "page" : undefined} data-tab={t.href}
        onClick={() => { if (!on) { tapped(t.href); lens.moveTo(t.href); } }}
        className={`relative z-10 flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-xs font-semibold capitalize transition active:scale-95 ${on ? "text-ink" : "text-ink/80"}`}>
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
      <div className="mx-auto flex w-full max-w-[30rem] items-end gap-3 sm:max-w-[29rem]">
        <div ref={lens.bar} onPointerDown={compact.expand}
          className="glass glass-dock tabbar-body pointer-events-auto relative flex min-w-0 flex-1 touch-pan-y items-center rounded-full p-[5px]">
          {/* The bright "lens" behind the selected tab; slides to a tapped tab straight away. */}
          <span aria-hidden data-testid="tab-lens"
            className={`lens ${lens.animate ? "" : "!transition-none"}`}
            style={{ width: lens.pos?.w ?? 0, transform: `translateX(${lens.pos?.x ?? 0}px)`, opacity: lens.pos ? 1 : 0 }} />
          {tab(TABS[0])}
          {tab(TABS[1])}
          {tab(TABS[2])}
          {tab(TABS[3])}
        </div>
        {newMatch && (
          <div className="pointer-events-auto">
            {newMatch.ways.repeat || newMatch.ways.ask
              ? <NewMatchMenu shared ways={newMatch.ways} team={newMatch.team} label="New match" className={NEW_BUTTON}><PlusIcon size={26} /></NewMatchMenu>
              : <Link href="/new" aria-label="New match" className={NEW_BUTTON}><PlusIcon size={26} /></Link>}
          </div>
        )}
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
