import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageNote, PlainPage } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";
import { createClient } from "@/lib/supabase/server";
import { formatRupees } from "@/lib/money/split";
import { signOut } from "../dashboard/actions";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Account on hold" };

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

/** Shown to a number that left a debt a team gave up on in the last 6 months. */
export default async function OnHoldPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_hold");
  const hold = (Array.isArray(data) ? data[0] : null) as { on_hold_until: string; amount_paise: number; teams: string | null } | null;
  if (!hold) redirect("/dashboard");

  mustAnswer();
  return (
    <PlainPage label="Account on hold" title="You Can't Use CricSplit Yet">
      <section className={`${ui.card} p-[1.125rem]`}><Steady>
        <p className="text-sm text-muted">Unpaid, written off by {hold.teams ?? "a team"}</p>
        <p className="amount-hero mt-1 text-[2.875rem] font-light text-owe">{formatRupees(Number(hold.amount_paise))}</p>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          When you left, this money was still owed and the team gave up on it. So this number is on hold until{" "}
          <strong className="font-semibold text-ink">{dateFmt.format(new Date(hold.on_hold_until))}</strong>.
        </p>
        <p className="mt-4 font-semibold">Want to use CricSplit sooner?</p>
        <p className="mt-0.5 text-[15px] leading-relaxed text-muted">
          Pay {hold.teams ?? "the team"} directly and ask the captain or treasurer to mark it as paid.
          The hold lifts straight away.
        </p>
      </Steady></section>
      <PageNote>
        Think this is a mistake? Email <a href={`mailto:${APP.supportEmail}`} className={`${ui.link} normal-case`}>{APP.supportEmail}</a>.
      </PageNote>
      <form action={signOut} className="mt-5">
        <button className={ui.buttonGhost}>Log out</button>
      </form>
    </PlainPage>
  );
}
