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
];

export default async function Landing() {
  const announcement = await landingAnnouncement();
  return (
    <div className="min-h-dvh">
      <header className="matchday pb-28 text-white">
        <div className="relative z-10 mx-auto w-full max-w-lg px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandMark size={34} />
            <span className="font-display text-xl font-extrabold">{APP.name}</span>
          </div>
          <h1 className="mt-7 font-display text-[2.2rem] font-extrabold leading-[1.05] tracking-tight">
            Stop chasing the squad for match money.
          </h1>
          <p className="mt-2 text-white/85">Split costs, collect on UPI, see who pays on time.</p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg px-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
        {/* Log in right here: phone + WhatsApp code, or Google */}
        <section id="login" aria-label="Log in"
          className="animate-rise relative z-10 -mt-20 [&>div]:rounded-[1.6rem] [&>div]:border-0 [&>div]:shadow-[0_18px_40px_-22px_rgb(15_61_40/0.55)]">
          <LoginForm next="/dashboard" googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "on"} />
        </section>
        <p className="mt-3 text-center text-xs text-muted">
          No password. By continuing you agree to our{" "}
          <Link href="/terms" className="font-semibold text-pitch underline-offset-2 hover:underline">Terms of Service</Link> and{" "}
          <Link href="/privacy" className="font-semibold text-pitch underline-offset-2 hover:underline">privacy notice</Link>.
        </p>
        <Announcement data={announcement} className="mt-6" />

        <h2 className="mt-10 font-display text-xl font-extrabold">How a match looks</h2>
        <section className="mt-3 overflow-hidden rounded-[1.6rem] bg-card shadow-[0_10px_30px_-22px_rgb(15_61_40/0.6)]">
          <div className="relative flex items-center justify-between bg-panel px-5 py-4 text-white">
            <span aria-hidden className="absolute -bottom-12 -right-8 h-36 w-36 rounded-full border-[18px] border-white/5" />
            <span className="flex w-24 flex-col items-center gap-1.5 text-[13px] font-bold"><TeamBadge name="Office XI" />Office XI</span>
            <span className="rounded-full bg-bail px-2.5 py-1 text-sm font-extrabold text-ink">VS</span>
            <span className="flex w-24 flex-col items-center gap-1.5 text-[13px] font-bold"><TeamBadge name="Home XI" tone="blue" />Home XI</span>
          </div>
          <div className="p-5">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-sm font-semibold capitalize text-muted">Match cost, 11 played</p>
                <p className="numerals text-[2.2rem] font-extrabold leading-tight">₹6,600</p>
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
                  <span className="numerals text-lg font-extrabold">{r.amount}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <ul className="mt-6 space-y-3">
          {points.map((p) => (
            <li key={p.title} className="rounded-[1.25rem] bg-card px-5 py-4 shadow-[0_6px_18px_-14px_rgb(15_61_40/0.6)]">
              <p className="font-bold">{p.title}</p>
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
