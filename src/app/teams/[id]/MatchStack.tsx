"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Steady } from "@/components/Steady";
import { Tip } from "@/components/Tip";
import { Pending } from "@/components/forms";
import { ui } from "@/components/ui";
import { olderTickets } from "./older-tickets";

const EASE = "cubic-bezier(.22,.8,.25,1)";
/** How far each ticket behind peeks out below the one before it. */
const PEEK = 13;
const AWAY = "translateX(-112%) rotate(-7deg)";
const SEEN = "cs-stack-seen";
const HOW = {
  terms: [
    { term: "Swipe left", text: "the next older match." },
    { term: "Swipe right", text: "back to the one before." },
    { term: "Tap a ticket", text: "opens the match." },
  ],
};
/** Tickets that arrive later stay out of sight until the pile is laid out again. */
const HIDDEN = { opacity: 0 };
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Finished matches as a pile of tickets (owner, 26 Dec 2026): two peek out from below; a swipe to the left puts the front one at the
 * back and shows the next older match, to the right brings it back, round and round. "See all 7" lays them out as a list.
 * The cards are moved straight on the page while a finger is on them; React only knows which one is in front.
 */
export function MatchStack({ label, tickets: first, total, older }: {
  label: string; tickets: React.ReactNode[]; total: number;
  /** Set when there are more than the page sent: they follow near the end of the pile, or with "Show Older". */
  older?: { teamId: string; pile: "done" | "archived"; last: string };
}) {
  const [extra, setExtra] = useState<{ tickets: React.ReactNode[]; last: string | null }>({ tickets: [], last: older?.last ?? null });
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const tickets = [...first, ...extra.tickets];
  const n = tickets.length;
  const [top, setTop] = useState(0);
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const front = useRef(0);
  const busy = useRef(false);
  const swiped = useRef(false);
  const drag = useRef<{ x: number; y: number; t: number; id: number; on: boolean; dx: number } | null>(null);
  const peek = Math.min(2, n - 1);

  const cards = () => [...(list.current?.children ?? [])] as HTMLElement[];
  /** How many are on the page right now: older ones can arrive halfway through a swipe. */
  const size = () => Math.max(1, list.current?.children.length ?? 1);
  const at = useCallback((i: number) => (i - front.current + size()) % size(), []);
  const rest = useCallback((p: number) => { const q = Math.min(Math.max(p, 0), peek); return `translateY(${q * PEEK}px) scale(${1 - q * 0.05})`; }, [peek]);
  /** Every ticket at its place in the pile. `lift`: how far (0 to 1) the ones behind have moved up while the front one is pulled away. */
  const lay = useCallback((ms: number, skip = -1, lift = 0) => {
    cards().forEach((c, i) => {
      if (i === skip) return;
      const p = at(i);
      c.style.transition = ms ? `transform ${ms}ms ${EASE}, opacity ${ms}ms` : "none";
      c.style.transform = rest(p - lift);
      c.style.opacity = p <= peek + (lift ? 1 : 0) ? "1" : "0";
      c.style.zIndex = String(size() - p);
    });
  }, [at, peek, rest]);

  // A change in the list (a match reopened, say) starts from the newest again.
  const newest = older?.last ?? null;
  useEffect(() => { front.current = 0; setTop(0); setExtra({ tickets: [], last: newest }); }, [first.length, total, newest]);
  useLayout(() => {
    if (all) cards().forEach((c) => c.removeAttribute("style"));
    else if (!busy.current) lay(0);
  }, [all, lay, n]);

  const loadOlder = useCallback(async () => {
    if (!older || !extra.last || loading) return;
    setLoading(true);
    setFailed(false);
    try {
      const got = await olderTickets(older.teamId, older.pile, extra.last);
      setExtra((e) => ({ tickets: [...e.tickets, ...got.tickets], last: got.last }));
    } catch { setFailed(true); }
    setLoading(false);
  }, [older, extra.last, loading]);
  // A few tickets before the end, the next ones are fetched.
  const near = !all && n < total && top >= n - 5 && !failed;
  useEffect(() => { if (near) void loadOlder(); }, [near, loadOlder]);

  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const turnTo = (i: number) => {
    const inside = list.current?.contains(document.activeElement);
    front.current = i;
    setTop(i);
    seen();
    if (inside) requestAnimationFrame(() => cards()[i]?.querySelector<HTMLElement>("a")?.focus({ preventScroll: true }));
  };

  async function next() {
    if (busy.current || n < 2) return;
    busy.current = true;
    const i = front.current, card = cards()[i], ms = calm() ? 0 : 1;
    card.style.zIndex = String(n + 1);
    card.style.transition = `transform ${210 * ms}ms ease-out`;
    card.style.transform = AWAY;
    turnTo((i + 1) % size());
    lay(330 * ms, i);
    await wait(200 * ms);
    // Now behind the others: back in from the side, to the bottom of the pile.
    card.style.zIndex = "0";
    card.style.transition = `transform ${320 * ms}ms ${EASE}`;
    card.style.transform = rest(size() - 1);
    await wait(310 * ms);
    busy.current = false;
    if (list.current && !list.current.dataset.all) lay(160 * ms);
  }

  async function back() {
    if (busy.current || n < 2) return;
    busy.current = true;
    const i = (front.current - 1 + size()) % size(), card = cards()[i], ms = calm() ? 0 : 1;
    if (!card.dataset.pulled) { card.style.transition = "none"; card.style.transform = AWAY; void card.offsetWidth; }
    delete card.dataset.pulled;
    turnTo(i);
    lay(330 * ms, i);
    card.style.opacity = "1";
    card.style.zIndex = String(n + 1);
    card.style.transition = `transform ${330 * ms}ms ${EASE}`;
    card.style.transform = "none";
    await wait(330 * ms);
    busy.current = false;
    if (list.current && !list.current.dataset.all) lay(0);
  }

  function move(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    if (!d.on) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(e.clientY - d.y) > Math.abs(dx)) { drag.current = null; return; }
      d.on = true;
      list.current?.setPointerCapture(e.pointerId);
    }
    d.dx = dx;
    const all = cards(), i = front.current, before = (i - 1 + n) % n, width = list.current!.clientWidth;
    if (dx < 0) {
      delete all[before].dataset.pulled;
      lay(0, i, Math.min(1, (-dx / width) * 1.3));
      Object.assign(all[i].style, { transition: "none", zIndex: String(n + 1), transform: `translateX(${dx}px) rotate(${dx * 0.02}deg)` });
    } else {
      const k = Math.min(1, (dx / width) * 1.35);
      lay(0, before);
      all[before].dataset.pulled = "";
      Object.assign(all[before].style, { transition: "none", opacity: "1", zIndex: String(n + 1), transform: `translateX(${-112 + 112 * k}%) rotate(${-7 + 7 * k}deg)` });
    }
  }

  function letGo(e: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    // The click that follows a swipe must not open the match.
    swiped.current = true;
    setTimeout(() => { swiped.current = false; }, 60);
    const far = Math.abs(d.dx), quick = far / Math.max(1, e.timeStamp - d.t) > 0.45 && far > 28;
    if (e.type === "pointerup" && (far > list.current!.clientWidth * 0.24 || quick)) return void (d.dx < 0 ? next() : back());
    const card = cards()[(front.current - 1 + n) % n];
    if (card.dataset.pulled === undefined) return lay(260);
    delete card.dataset.pulled;
    card.style.transition = `transform 220ms ${EASE}`;
    card.style.transform = AWAY;
    busy.current = true;
    setTimeout(() => { busy.current = false; if (list.current && !list.current.dataset.all) lay(0); }, 220);
  }

  // Once per phone: the front ticket moves a little to the left and back, to show that the pile swipes.
  useEffect(() => {
    const el = list.current;
    if (!el || n < 2 || all) return;
    try { if (localStorage.getItem(SEEN)) return; } catch { return; }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setTimeout>;
    const watch = new IntersectionObserver((s) => {
      clearTimeout(timer);
      if (!s.some((x) => x.isIntersecting)) return;
      timer = setTimeout(() => {
        watch.disconnect();
        try { if (localStorage.getItem(SEEN)) return; } catch { return; }
        if (busy.current || drag.current) return;
        seen();
        (el.children[front.current] as HTMLElement | undefined)?.animate(
          [{ transform: "none" }, { transform: "translateX(-46px) rotate(-1.5deg)", offset: 0.4 }, { transform: "none" }], { duration: 1000, easing: "ease-in-out" });
      }, 700);
    }, { threshold: 0.9 });
    watch.observe(el);
    return () => { clearTimeout(timer); watch.disconnect(); };
  }, [n, all]);

  if (n < 2) return <ul aria-label={label}><Steady>{tickets.map((t, i) => <li key={i}>{t}</li>)}</Steady></ul>;
  return (
    <div>
      <ul ref={list} aria-label={label} data-testid="match-stack" data-all={all || undefined} className={all ? "space-y-3" : `match-stack match-stack-${peek}`}
        onPointerDown={(e) => { if (!all && !busy.current && !e.button && e.isPrimary) drag.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, on: false, dx: 0 }; }}
        onPointerMove={move} onPointerUp={letGo} onPointerCancel={letGo}
        onDragStart={(e) => { if (!all) e.preventDefault(); }}
        onClickCapture={(e) => { if (swiped.current) { e.preventDefault(); e.stopPropagation(); } }}
        onKeyDown={(e) => { if (all) return; if (e.key === "ArrowRight") next(); else if (e.key === "ArrowLeft") back(); }}><Steady>
        {tickets.map((t, i) => <li key={i} inert={!all && i !== top} style={i >= first.length ? HIDDEN : undefined}>{t}</li>)}
      </Steady></ul>
      {all && n < total && (
        <button type="button" onClick={loadOlder} disabled={loading} className={`${ui.buttonGhost} mt-3`}>
          {loading ? <Pending>Loading</Pending> : failed ? "Couldn't load. Try Again" : "Show Older"}
        </button>
      )}
      <div className="mt-1 flex min-h-11 items-center justify-between px-0.5 text-[15px] text-muted">
        <span className="flex items-center">
          <span className="numerals" aria-live="polite" data-testid="stack-count">{all ? (n < total ? `${n} of ${total}` : `${total} matches`) : `${top + 1} of ${total}`}</span>
          {!all && <Tip content={HOW} label="swiping the tickets" />}
        </span>
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={`${ui.link} min-h-11 text-[15px]`}>{all ? "Stack Them" : `See All ${total}`}</button>
      </div>
    </div>
  );
}

function seen() {
  try { localStorage.setItem(SEEN, "1"); } catch { /* private tab: it may nudge again */ }
}
