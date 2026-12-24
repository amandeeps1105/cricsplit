import Link from "next/link";
import { BrandMark } from "@/components/Brand";
import { Ground, GroundSheet } from "@/components/Ground";
import { GroundPreload } from "@/components/GroundPreload";
import { SectionTitle } from "@/components/kit";
import { Ticket, TicketStub } from "@/components/Ticket";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";
import { LoginForm } from "./login/LoginForm";
import { LoginLegal } from "./login/LoginLegal";
import { FormInfo } from "@/components/FormInfo";
import { Announcement } from "@/components/Announcement";
import { landingAnnouncement } from "@/lib/announcement";
import { Steady } from "@/components/Steady";

const points = [
  { title: "Split in seconds", body: "Tick who played and add the costs. Everyone's share is worked out, even with waivers and reduced fees." },
  { title: "Collect on UPI", body: "Players get a QR code with the amount already filled in. The treasurer approves with a tap." },
  { title: "See who pays on time", body: "Every player has a Form, from A+ to E, for how quickly they settle up." },
  { title: "Want it for your team?", body: "Log in and tap Start a team. We're letting teams in a few at a time: send a short request and we'll message you." },
];

export default async function Landing() {
  const announcement = await landingAnnouncement();
  return (
    <>
    <GroundPreload photo="aerial" />
    <Ground photo="aerial" height={153.85} room={107} top={<>
      <header className="mx-auto w-full max-w-lg px-4 pt-[max(1.125rem,env(safe-area-inset-top))] sm:px-6">
        <div className="flex min-h-[2.875rem] items-center gap-[7px] font-display text-lg font-[650] !tracking-[-0.02em]">
          <BrandMark size={36} variant="glyph" className="-m-1.5 shrink-0" /> {APP.name}
        </div>
        <h1 className="px-1.5 pt-3.5 font-display text-[min(3.25rem,14cqw)] font-medium leading-[1.02] !tracking-[-0.05em]">
          Match costs,<br />settled.
        </h1>
      </header>
      <div aria-hidden className="h-[calc(var(--u)*108-190px)] shrink-0" />
      </>}>
      <GroundSheet grass>
        <main className="mx-auto w-full max-w-lg px-4 pb-8 sm:px-6"><Steady>
          {/* Log in right here: phone + WhatsApp code, or Google */}
          <section id="login" aria-label="Log in"><Steady>
            <LoginForm next="/dashboard" googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "on"} />
          </Steady></section>
          <Announcement data={announcement} className="mt-6" />

          <SectionTitle><span className="normal-case">How a Match Looks</span></SectionTitle>
          <Ticket title={<>Office XI <span className="text-base text-muted">vs</span> Home XI</>}
            stub={<TicketStub amount top="Match cost" main="₹6,600" bottom="₹600 each" />}>
            11 played. Split automatically.
          </Ticket>

          <ul className={`${ui.card} mt-3 divide-y divide-line px-[1.125rem]`}><Steady>
            {points.map((p) => (
              <li key={p.title} className="py-3.5">
                <p className="font-semibold">{p.title}</p>
                <p className="text-sm text-muted">{p.body}</p>
                {p.title.startsWith("See who pays") && <FormInfo />}
              </li>
            ))}
          </Steady></ul>

          <LoginLegal />
          <nav className="mt-3 flex justify-center gap-6 text-sm text-muted">
            <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink">Privacy</Link>
            <a href={`mailto:${APP.supportEmail}`} className="inline-flex min-h-11 items-center hover:text-ink">Contact</a>
          </nav>
        </Steady></main>
      </GroundSheet>
    </Ground>
    </>
  );
}
