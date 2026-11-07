import Link from "next/link";
import { Brand } from "@/components/Brand";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";

export default function Home() {
  return (
    <main className={`${ui.page} flex flex-col`}>
      <div className={`${ui.shell} flex flex-1 flex-col`}>
        <Brand />
        <div className="flex flex-1 flex-col justify-center space-y-6 py-12">
          <h1 className="text-4xl font-bold leading-tight tracking-tight">
            Split match costs.
            <br />
            <span className="text-pitch-700">Settle up fast.</span>
          </h1>
          <p className="text-lg text-muted">
            Ground fee, balls, food: {APP.name} splits it among whoever played, tells everyone what they owe, and keeps
            track of who's paid.
          </p>
          <Link href="/login" className={ui.button}>
            Log in with WhatsApp
          </Link>
        </div>
        <footer className="flex gap-4 text-sm text-muted">
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <a href={`mailto:${APP.supportEmail}`} className="hover:text-ink">Contact</a>
        </footer>
      </div>
    </main>
  );
}
