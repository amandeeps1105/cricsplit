import type { Metadata } from "next";
import Link from "next/link";
import { AlertIcon, PaidIcon } from "@/components/icons";
import { PageNote, PlainPage, Verdict } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { confirmChange } from "./actions";
import { mustAnswer } from "@/lib/server/answered";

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

  const title = status === "waiting" ? "Change Your CricSplit Number?" : status === "confirmed" ? "Confirmed"
    : status === "used" ? "This Number Change Is Already Done" : status === "expired" ? "This Link Has Expired" : "This Link Didn't Work";

  mustAnswer();
  return (
    <PlainPage brand label="Your login number" title={title}>
      {status === "waiting" ? (
        <>
          <form action={confirmChange} className={`${ui.card} space-y-4 p-[1.125rem]`}>
            <input type="hidden" name="t" value={t} />
            <p className="text-[15px] leading-relaxed text-muted">
              Someone asked to move your CricSplit login to the number ending <b className="text-ink">{p.target?.slice(-4)}</b>.
              Only confirm if that was you.
            </p>
            <button className={ui.button}>Yes, confirm the change</button>
          </form>
          <PageNote>
            Not you? Don&apos;t press anything, and email <a href="mailto:hello@cricsplit.com" className="font-semibold underline">hello@cricsplit.com</a>{" "}
            straight away. Nothing changes without this confirmation.
          </PageNote>
        </>
      ) : status === "confirmed" ? (
        <Verdict tone="good" icon={<PaidIcon size={26} />}>
          Go back to CricSplit where you asked for the change. Within 15 minutes, send the WhatsApp code to your new number and enter it there.
        </Verdict>
      ) : status === "used" ? (
        <Verdict tone="good" icon={<PaidIcon size={26} />}>Nothing more to do here.</Verdict>
      ) : (
        <Verdict tone="bad" icon={<AlertIcon size={26} />}>
          Links work for an hour, and only the newest one. Start the change again in CricSplit: Profile, Mobile number, Change.
        </Verdict>
      )}
      <Link href="/profile" className={`${status === "waiting" ? ui.buttonGhost : ui.button} mt-4`}>Open CricSplit</Link>
    </PlainPage>
  );
}
