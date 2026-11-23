import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { confirmChange } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Confirm your new number", robots: { index: false } };

/**
 * Where the "confirm your new number" email link lands. Open to everyone (it's
 * usually opened in a mail app). Opening it changes nothing: mail scanners open
 * links by themselves, so the player presses Confirm.
 */
export default async function ConfirmChangePage({ searchParams }: { searchParams: Promise<{ t?: string; done?: string }> }) {
  const { t = "", done } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc("preview_contact_change", { p_token: t });
  const p = (data ?? { status: "invalid" }) as { status: "waiting" | "confirmed" | "used" | "expired" | "invalid"; target?: string };
  const status = done === "confirmed" || p.status === "confirmed" ? "confirmed" : p.status;

  return (
    <main className={ui.page}>
      <div className="space-y-6">
        <Brand />
        {status === "waiting" && (
          <form action={confirmChange} className={`${ui.card} space-y-4 p-5`}>
            <input type="hidden" name="t" value={t} />
            <h1 className="font-display text-xl font-semibold">Change your CricSplit number?</h1>
            <p className="text-sm text-muted">
              Someone asked to move your CricSplit login to the number ending <b className="text-ink">{p.target?.slice(-4)}</b>.
              Only confirm if that was you.
            </p>
            <button className={ui.button}>Yes, confirm the change</button>
            <p className={ui.hint}>
              Not you? Don&apos;t press anything, and email <a href="mailto:hello@cricsplit.com" className="font-semibold underline">hello@cricsplit.com</a>{" "}
              straight away. Nothing changes without this confirmation.
            </p>
          </form>
        )}
        {status === "confirmed" && (
          <div className={ui.success} role="status">
            <h1 className="text-lg font-semibold">Confirmed</h1>
            <p className="mt-1">Go back to CricSplit where you asked for the change. Within 15 minutes, send the WhatsApp code to your new number and enter it there.</p>
          </div>
        )}
        {status !== "waiting" && status !== "confirmed" && (
          <div className={ui.error} role="alert">
            <h1 className="text-lg font-semibold">
              {status === "used" ? "This number change is already done" : status === "expired" ? "This link has expired" : "This link didn't work"}
            </h1>
            <p className="mt-1">
              {status === "used" ? "Nothing more to do here." : "Links work for an hour, and only the newest one. Start the change again in CricSplit: Profile, Mobile number, Change."}
            </p>
          </div>
        )}
        <Link href="/profile" className={ui.buttonSmall}>Open CricSplit</Link>
      </div>
    </main>
  );
}
