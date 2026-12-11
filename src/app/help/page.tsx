import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";
import { CAPTAIN_GUIDE, FAQS, PLAYER_GUIDE, type GuideTopic } from "@shared/guide";
import { OpenFromLink } from "./OpenFromLink";

export const metadata: Metadata = { title: "Help" };

function Topics({ topics }: { topics: GuideTopic[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {topics.map((t) => (
        <article key={t.id} id={t.id} className={`${ui.card} overflow-hidden`}>
          <div className="border-b border-line bg-wash px-4 pt-4">
            {/* Taken automatically from the test copy with made-up players. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/guide/${t.id}.webp`} alt="" loading="lazy" width={380} height={300}
              className="mx-auto h-auto w-full max-w-[19rem] rounded-t-xl border border-b-0 border-line shadow-sm" />
          </div>
          <div className="p-4">
            <h3 className="font-display text-lg font-semibold">{t.title}</h3>
            <ol className="mt-2 space-y-1.5 text-sm">
              {t.steps.map((step, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="numerals grid h-5 w-5 shrink-0 place-items-center rounded-full bg-turf text-xs font-bold text-pitch">{i + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </article>
      ))}
    </div>
  );
}

export default function HelpPage() {
  return (
    <>
      <TopBar back="/profile" title="Help" />
      <main className={`${ui.page} sm:max-w-3xl`}>
        <h1 className={ui.h1}>How CricSplit works</h1>
        <nav aria-label="Help sections" className="mt-4 flex flex-wrap gap-2">
          <a href="#players" className={ui.buttonSmall}>For players</a>
          <a href="#captains" className={ui.buttonSmall}>For captains &amp; treasurers</a>
          <a href="#faqs" className={ui.buttonSmall}>FAQs</a>
        </nav>

        <h2 id="players" className={`${ui.h2} mb-3 mt-7 scroll-mt-20`}>For players</h2>
        <Topics topics={PLAYER_GUIDE} />

        <h2 id="captains" className={`${ui.h2} mb-3 mt-8 scroll-mt-20`}>For captains &amp; treasurers</h2>
        <Topics topics={CAPTAIN_GUIDE} />

        <h2 id="faqs" className={`${ui.h2} mb-3 mt-8 scroll-mt-20`}>Questions and answers</h2>
        <OpenFromLink />
        <div className={`${ui.card} divide-y divide-line`}>
          {FAQS.map((f) => (
            <details key={f.q} id={f.id} className="group scroll-mt-20">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-4 py-3.5 font-semibold [&::-webkit-details-marker]:hidden">
                {f.q}
                <svg width="16" height="16" viewBox="0 0 12 12" aria-hidden className="mt-1 shrink-0 text-muted transition group-open:rotate-180">
                  <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <p className="px-4 pb-4 text-sm leading-relaxed text-muted">{f.a}</p>
              {f.picture && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/guide/${f.picture}.webp`} alt="" loading="lazy" width={380} height={300}
                  className="mx-4 mb-4 h-auto w-[calc(100%-2rem)] rounded-2xl border border-line" />
              )}
            </details>
          ))}
        </div>
        <p className={`${ui.hint} mt-5 text-center`}>
          Still stuck? Email <a href={`mailto:${APP.supportEmail}`} className={`${ui.link} normal-case`}>{APP.supportEmail}</a>
        </p>
        <p className={`${ui.hint} mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1`}>
          <Link href="/terms" className={ui.link}>Terms of Service</Link>
          <Link href="/privacy" className={ui.link}>Privacy notice</Link>
          <Link href="/licences" className={ui.link}>Open-source licences</Link>
        </p>
      </main>
    </>
  );
}
