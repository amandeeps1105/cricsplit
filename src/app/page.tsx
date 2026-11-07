import Link from "next/link";
import { Brand } from "@/components/Brand";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";

const sample = [
  { name: "Amandeep", amount: "₹660" },
  { name: "Vikram", amount: "₹660" },
  { name: "Rahul", amount: "₹300", note: "reduced" },
  { name: "Sunil", amount: "₹0", note: "man of the match" },
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 pb-8 pt-5 sm:px-6">
      <Brand />

      <section className="outfield-stripes animate-rise relative mt-6 overflow-hidden rounded-[1.6rem] p-5 text-white shadow-[0_24px_50px_-28px_rgb(11_42_29/0.9)]">
        <div className="pointer-events-none absolute inset-2 rounded-[1.25rem] border border-white/10" />
        <div className="relative">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm text-board-text">Office XI vs Infosys</p>
              <p className="font-display text-lg font-semibold">Saturday, Sector 21 ground</p>
            </div>
            <span className="rounded-full bg-bail px-2.5 py-1 text-xs font-bold text-board">11 played</span>
          </div>
          <p className="numerals mt-5 text-[3.1rem] font-extrabold leading-none">₹6,600</p>
          <p className="text-sm text-board-text">Ground, balls and lunch, split automatically</p>
          <ul className="mt-5 divide-y divide-board-line border-t border-board-line">
            {sample.map((r) => (
              <li key={r.name} className="flex items-center justify-between py-2">
                <span>
                  {r.name}
                  {r.note && <span className="ml-2 text-xs text-bail">{r.note}</span>}
                </span>
                <span className="numerals text-xl font-bold">{r.amount}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="mt-8 space-y-3">
        <h1 className="font-display text-[2.25rem] font-bold leading-[0.95] tracking-tight">
          Stop chasing the squad for match money.
        </h1>
        <p className="text-lg text-muted">
          {APP.name} splits each match among whoever played, tells everyone what they owe on WhatsApp, and keeps score
          of who pays on time.
        </p>
      </div>

      <div className="mt-auto pt-8">
        <Link href="/login" className={ui.button}>
          Log in with your mobile number
        </Link>
        <nav className="mt-5 flex justify-center gap-6 text-sm text-muted">
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <a href={`mailto:${APP.supportEmail}`} className="hover:text-ink">Contact</a>
        </nav>
      </div>
    </main>
  );
}
