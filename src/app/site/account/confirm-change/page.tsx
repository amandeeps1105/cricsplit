import type { Metadata } from "next";
import Link from "next/link";
import { confirmChange } from "@/app/account/confirm-change/actions";
import { changeState } from "@/app/account/confirm-change/state";
import { Message } from "@/components/site/SiteShell";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Confirm your new number", robots: { index: false } };

/** As in the app: opening the link changes nothing, he presses Confirm. */
export default async function SiteConfirmChangePage({ searchParams }: { searchParams: Promise<{ t?: string; done?: string }> }) {
  const { t = "", done } = await searchParams;
  const { status, title, ending } = await changeState(t, done);
  mustAnswer();
  const open = <Link className={`cta${status === "waiting" ? " ghost" : ""}`} href="/profile">Open CricSplit</Link>;
  if (status === "waiting") {
    return (
      <Message title={title}
        actions={<><form action={confirmChange}><input type="hidden" name="t" value={t} /><button className="cta">Yes, Confirm the Change</button></form>{open}</>}
        foot={<>Not you? Don&apos;t press anything, and email <a href="mailto:hello@cricsplit.com">hello@cricsplit.com</a> straight away. Nothing changes without this confirmation.</>}>
        Someone asked to move your CricSplit login to the number ending <b>{ending}</b>. Only confirm if that was you.
      </Message>
    );
  }
  return (
    <Message title={title} ok={status === "confirmed" || status === "used"} actions={open}>
      {status === "confirmed" ? "Go back to CricSplit where you asked for the change. Within 15 minutes, send the WhatsApp code to your new number and enter it there."
        : status === "used" ? "Nothing more to do here."
          : "Links work for an hour, and only the newest one. Start the change again in CricSplit: Profile, Mobile number, Change."}
    </Message>
  );
}
