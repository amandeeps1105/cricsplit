import Link from "next/link";
import { BrandMark } from "@/components/Brand";
import { ui } from "@/components/ui";

/** A link that leads nowhere (an old match, a mistyped address). */
export default function NotFound() {
  return (
    <div className="sky min-h-dvh">
      <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col items-center justify-center px-6 text-center">
        <BrandMark size={64} />
        <p className="label-mono mt-6 text-ink/70">Error 404</p>
        <h1 className="mt-2 font-display text-[1.9rem] font-semibold leading-tight tracking-tight">This page isn&apos;t here</h1>
        <p className="mt-2 text-muted">The link may be old, or the match or team was removed. Your dues and payments are safe.</p>
        <Link href="/dashboard" className={`${ui.button} mt-6`}>Go to Home</Link>
      </main>
    </div>
  );
}
