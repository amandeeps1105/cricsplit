import { RopePage } from "@/components/Ground";
import type { Metadata } from "next";
import Link from "next/link";
import { ui } from "@/components/ui";
import { CAPTAIN_GUIDE, CONTACT, FAQS, PLAYER_GUIDE, type GuideTopic } from "@shared/guide";
import { Line } from "@/components/LegalText";
import { Fold } from "@/components/Fold";
import { COLUMN, GroundHead, PHOTO_TITLE } from "@/components/GroundHead";
import { PageMain, Steady } from "@/components/Steady";
import { HelpBack } from "@/components/HelpBack";
import { GuidePicture } from "@/components/GuidePicture";
import { Tabs } from "@/components/Tabs";

export const metadata: Metadata = { title: "Help" };

/** Topics with their steps and a picture; the picture is downloaded only when its topic is opened. */
function Topics({ topics, group }: { topics: GuideTopic[]; group: string }) {
  return (
    <div className={`${ui.card} under-topbar divide-y divide-line`}><Steady>
      {topics.map((t) => (
        <Fold key={t.id} id={t.id} group={group} title={<span className="capitalize">{t.title}</span>}>
          <ol className="space-y-2 text-[15px] text-muted"><Steady>
            {t.steps.map((step, i) => (
              <li key={i} className="flex gap-2"><span className="numerals w-5 shrink-0 text-right">{i + 1}.</span><span>{step}</span></li>
            ))}
          </Steady></ol>
          {/* Taken automatically from the test copy with made-up players. */}
          <GuidePicture id={t.id} width={380} height={300}
            className="mx-auto mt-4 h-auto w-full max-w-[19rem] rounded-2xl border border-line" />
        </Fold>
      ))}
    </Steady></div>
  );
}

export default function HelpPage() {
  return (
    <RopePage>
      <GroundHead start={<HelpBack />} space={[0, 0]}>
        <h1 className={`${PHOTO_TITLE} pt-3.5`}>How It Works</h1>
      </GroundHead>
      <PageMain className={`${COLUMN} pt-4`}>
        <Tabs label="Help sections" items={[
          { id: "players", label: "Players", content: <><h2 className="sr-only">For players</h2><Topics topics={PLAYER_GUIDE} group="players" /></> },
          { id: "captains", label: "Captains", content: <><h2 className="sr-only">For captains &amp; treasurers</h2><Topics topics={CAPTAIN_GUIDE} group="captains" /></> },
          { id: "faqs", label: "FAQs", content: (
            <>
              <h2 className="sr-only">Questions and answers</h2>
              <div className={`${ui.card} under-topbar divide-y divide-line`}><Steady>
                {FAQS.map((f) => (
                  <Fold key={f.q} id={f.id} group="faq" title={f.q}>
                    <p className="text-[15px] leading-relaxed text-muted">{f.a}</p>
                    {f.picture && (
                      <GuidePicture id={f.picture} width={760} height={500}
                        className="mx-auto mt-4 h-auto w-full max-w-[480px]" />
                    )}
                  </Fold>
                ))}
              </Steady></div>
            </>
          ) },
        ]} />
        <section id="contact" aria-labelledby="contact-title" className={`${ui.card} mt-5 scroll-mt-20 space-y-3.5 p-[1.125rem] text-[15px] leading-relaxed`}><Steady>
          <h2 id="contact-title" className="text-lg font-[550] leading-snug tracking-[-0.02em]">Contact</h2>
          {CONTACT.map((c) => <div key={c.when}><h3 className="font-semibold">{c.when}</h3><p className="text-muted"><Line text={c.what} /></p></div>)}
        </Steady></section>
        <p className={`${ui.hint} mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1`}>
          <Link href="/terms" className={ui.link}>Terms of Service</Link>
          <Link href="/privacy" className={ui.link}>Privacy notice</Link>
          <Link href="/licences" className={ui.link}>Open-source licences</Link>
        </p>
      </PageMain>
    </RopePage>
  );
}
