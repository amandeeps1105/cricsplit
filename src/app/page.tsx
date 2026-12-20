import Link from "next/link";
import { BrandMark } from "@/components/Brand";
import { TeamBadge } from "@/components/kit";
import { APP } from "@/config/app";
import { LoginForm } from "./login/LoginForm";
import { FormInfo } from "@/components/FormInfo";
import { Announcement } from "@/components/Announcement";
import { landingAnnouncement } from "@/lib/announcement";

const sample = [
  { name: "Amandeep", amount: "₹660" },
  { name: "Vikram", amount: "₹660" },
  { name: "Rahul", amount: "₹300", note: "Reduced" },
  { name: "Sunil", amount: "₹0", note: "Player of the match" },
];

const points = [
  { title: "Split in seconds", body: "Tick who played and add the costs. Everyone's share is worked out, even with waivers and reduced fees." },
  { title: "Pay with one tap", body: "Players get a UPI link with the amount filled in. The treasurer approves with a tap." },
  { title: "Your Form, A+ to E", body: "Every player has a Form rating for how quickly they settle up. Stay in form, nobody likes being an E." },
  { title: "Want it for your team?", body: "Log in and tap Start a team. We're letting teams in a few at a time: send a short request and we'll message you." },
];

export default async function Landing() {
  const announcement = await landingAnnouncement();
  return (
    <div className="min-h-dvh">
      <header className="sky pb-8">
        <div className="relative z-10 mx-auto w-full max-w-lg px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandMark size={28} variant="glyph" />
            <span className="font-display text-xl font-semibold">{APP.name}</span>
          </div>

          {/* A stack of match cards: what the app keeps for you. */}
          <div aria-hidden className="relative mx-1 mt-7 h-[13.5rem]">
            <div className="obs absolute inset-x-6 top-0 h-40 -rotate-6 opacity-95 [background:linear-gradient(140deg,#0b3e3f,#15907f)] before:hidden">
              <div className="flex items-center justify-end gap-2.5 px-5 pt-4">
                <span className="label-mono text-white">Sunday Strikers</span>
                <i className="h-1 w-1 rounded-full bg-white/60" />
                <span className="label-mono text-white/80">₹500</span>
              </div>
            </div>
            <div className="obs obs-live absolute inset-x-0 top-9 rotate-2 p-5">
              <p className="label-mono text-muted">Sat 15 Nov · per player</p>
              <p className="mt-3 text-[2.9rem]"><span className="amount-hero"><span className="rs">₹</span>740<span className="paise">.00</span></span></p>
              <div className="obs-rule my-3.5" />
              <div className="flex items-center justify-between">
                <span className="flex">
                  {["AS", "VR", "RS", "NK"].map((n, i) => (
                    <span key={n} className={`grid h-7 w-7 place-items-center rounded-full text-[10px] font-bold ring-2 ring-obs-1 ${["bg-av1 text-av1-ink", "bg-av3 text-av3-ink", "bg-av2 text-av2-ink", "bg-av4 text-av4-ink"][i]} ${i ? "-ml-2" : ""}`}>{n}</span>
                  ))}
                </span>
                <span className="obs-chip">✓ 9 of 11 paid</span>
              </div>
            </div>
          </div>

          <h1 className="mt-8 font-display text-[2.4rem] font-semibold leading-[1.02] tracking-tight">
            Match costs,<br /><span className="font-light">settled.</span>
          </h1>
          <p className="mt-3 text-[16px] text-ink/75">Split costs, collect on UPI, see who pays on time. Stop chasing the squad for match money.</p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg px-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
        {/* Log in right here: phone + WhatsApp code, or Google */}
        <section id="login" aria-label="Log in" className="animate-rise relative z-10">
          <LoginForm next="/dashboard" googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "on"} />
        </section>
        <p className="mt-3 text-center text-xs text-muted">
          No password. By continuing you agree to our{" "}
          <Link href="/terms" className="font-semibold text-ink underline decoration-ink/25 underline-offset-2">Terms of Service</Link> and{" "}
          <Link href="/privacy" className="font-semibold text-ink underline decoration-ink/25 underline-offset-2">privacy notice</Link>.
        </p>
        <Announcement data={announcement} className="mt-6" />

        <h2 className="mt-10 font-display text-xl font-semibold">How a match looks</h2>
        <section className="obs mt-3 p-5">
          <div className="flex items-center justify-between">
            <span className="flex w-24 flex-col items-center gap-1.5 text-[13px] font-semibold"><TeamBadge name="Office XI" />Office XI</span>
            <span className="font-display text-xl font-light text-muted">vs</span>
            <span className="flex w-24 flex-col items-center gap-1.5 text-[13px] font-semibold"><TeamBadge name="Home XI" tone="blue" />Home XI</span>
          </div>
          <div className="obs-rule my-4" />
          <div className="flex items-end justify-between">
            <div>
              <p className="label-mono text-muted">Match cost, 11 played</p>
              <p className="mt-2 text-[2.2rem]"><span className="amount-hero"><span className="rs">₹</span>6,600</span></p>
            </div>
            <span className="rounded-full bg-turf px-2.5 py-1 text-xs font-bold text-pitch">Split automatically</span>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {sample.map((r) => (
              <li key={r.name} className="flex items-center justify-between py-2.5">
                <span className="font-medium">
                  {r.name}
                  {r.note && <span className="ml-2 rounded-full bg-gold-soft px-2 py-0.5 text-xs font-bold text-gold-ink">{r.note}</span>}
                </span>
                <span className="numerals text-[17px] font-semibold">{r.amount}</span>
              </li>
            ))}
          </ul>
        </section>

        <ul className="mt-6 space-y-3">
          {points.map((p) => (
            <li key={p.title} className="rounded-3xl border border-line bg-card px-5 py-4 shadow-[0_10px_24px_-20px_rgb(16_24_40/0.35)]">
              <p className="font-semibold">{p.title}</p>
              <p className="mt-0.5 text-sm text-muted">{p.body}</p>
              {p.title.startsWith("Your Form") && <FormInfo />}
            </li>
          ))}
        </ul>

        <nav className="mt-8 flex justify-center gap-6 text-sm text-muted">
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <a href={`mailto:${APP.supportEmail}`} className="hover:text-ink">Contact</a>
        </nav>
      </main>
    </div>
  );
}
