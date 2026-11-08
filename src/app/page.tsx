import Link from "next/link";
import { BrandMark } from "@/components/Brand";
import { TeamBadge } from "@/components/kit";
import { APP } from "@/config/app";

const sample = [
  { name: "Amandeep", amount: "₹660" },
  { name: "Vikram", amount: "₹660" },
  { name: "Rahul", amount: "₹300", note: "Reduced" },
  { name: "Sunil", amount: "₹0", note: "Man of the match" },
];

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="matchday pb-40 text-white">
        <div className="relative z-10 mx-auto w-full max-w-lg px-4 pt-6 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandMark size={30} />
            <span className="font-display text-xl font-extrabold">{APP.name}</span>
          </div>
          <h1 className="mt-8 font-display text-[2.3rem] font-extrabold leading-[1.05] tracking-tight">
            Stop chasing the squad for match money.
          </h1>
        </div>
      </header>

      <main className="mx-auto -mt-32 w-full max-w-lg flex-1 px-4 sm:px-6">
        <section className="animate-rise relative z-10 overflow-hidden rounded-[1.6rem] bg-white shadow-[0_18px_40px_-22px_rgb(15_61_40/0.55)]">
          <div className="relative flex items-center justify-between bg-ink px-5 py-4 text-white">
            <span aria-hidden className="absolute -bottom-12 -right-8 h-36 w-36 rounded-full border-[18px] border-white/5" />
            <span className="flex w-24 flex-col items-center gap-1.5 text-[13px] font-bold"><TeamBadge name="Office XI" />Office XI</span>
            <span className="rounded-full bg-bail px-2.5 py-1 text-sm font-extrabold text-ink">VS</span>
            <span className="flex w-24 flex-col items-center gap-1.5 text-[13px] font-bold"><TeamBadge name="Infosys" tone="blue" />Infosys</span>
          </div>
          <div className="p-5">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-sm font-semibold text-muted">Match cost, 11 played</p>
                <p className="numerals text-[2.4rem] font-extrabold leading-tight">₹6,600</p>
              </div>
              <span className="rounded-full bg-turf px-2.5 py-1 text-xs font-bold text-turf-deep">Split automatically</span>
            </div>
            <ul className="mt-3 divide-y divide-line">
              {sample.map((r) => (
                <li key={r.name} className="flex items-center justify-between py-2.5">
                  <span className="font-medium">
                    {r.name}
                    {r.note && <span className="ml-2 rounded-full bg-[#fbf0d2] px-2 py-0.5 text-xs font-bold text-[#7a5410]">{r.note}</span>}
                  </span>
                  <span className="numerals text-lg font-extrabold">{r.amount}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <p className="mt-6 text-lg text-muted">
          {APP.name} splits each match among whoever played, tells everyone what they owe on WhatsApp, and grades who
          pays on time, from A+ to E.
        </p>
      </main>

      <footer className="mx-auto w-full max-w-lg px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-8 sm:px-6">
        <Link href="/login"
          className="flex min-h-14 items-center justify-center rounded-2xl bg-ball px-4 text-base font-extrabold text-white shadow-[0_12px_24px_-12px_rgb(226_59_46/0.9)] active:scale-[0.98]">
          Log in with your mobile number
        </Link>
        <nav className="mt-5 flex justify-center gap-6 text-sm text-muted">
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <a href={`mailto:${APP.supportEmail}`} className="hover:text-ink">Contact</a>
        </nav>
      </footer>
    </div>
  );
}
