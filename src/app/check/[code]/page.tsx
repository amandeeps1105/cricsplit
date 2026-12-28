import type { Metadata } from "next";
import { AlertIcon, PaidIcon } from "@/components/icons";
import { PageNote, PlainPage, Verdict } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";
import { createClient } from "@/lib/supabase/server";
import { formatRupees } from "@/lib/money/split";
import { shortDateTime } from "@/lib/format";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Check a match statement", robots: { index: false, follow: false } };

type Check =
  | { found: false }
  | { found: true; ref: string; issued_at: string; team_name: string; match_label: string; total_paise: number;
      players: number; collected_paise: number; state: "same" | "changed" | "gone" };

const VERDICT = {
  same: { head: "Genuine", title: "Genuine CricSplit statement", tone: "good", body: "It matches our records: the match's costs and who shares them haven't changed since it was made." },
  changed: { head: "Changed Since", title: "Genuine, but the match has changed since", tone: "careful", body: "This statement was made by CricSplit, but the match's costs or players have been changed since. Ask the captain for a new one." },
  gone: { head: "Match Deleted", title: "Genuine, but the match no longer exists", tone: "careful", body: "This statement was made by CricSplit, but the match has since been deleted." },
} as const;

/**
 * Where the QR code on a match PDF leads. Anyone can open it, without logging
 * in. It shows a summary only: never player names or what anyone paid.
 */
export default async function CheckStatementPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const valid = /^[A-Za-z0-9_-]{20,40}$/.test(code);
  const { data } = valid ? await (await createClient()).rpc("check_statement", { p_token: code }) : { data: null };
  const c = (data ?? { found: false }) as Check;

  mustAnswer();
  return (
    <PlainPage brand label="Check a match statement" title={c.found ? VERDICT[c.state].head : "Not Found"}>
      {!c.found ? (
        <Verdict tone="bad" icon={<AlertIcon size={26} />} title="Not a CricSplit statement">
          We couldn&apos;t find this statement. If you scanned it from a PDF, the PDF may not be genuine. Ask the team&apos;s captain.
        </Verdict>
      ) : (
        <>
          <Verdict tone={VERDICT[c.state].tone} icon={c.state === "same" ? <PaidIcon size={26} /> : <AlertIcon size={26} />} title={VERDICT[c.state].title}>
            {VERDICT[c.state].body}
          </Verdict>
          <dl className={`${ui.card} mt-3.5 divide-y divide-line px-[1.125rem] text-[15px]`}><Steady>
            <Row label="Reference" value={c.ref} />
            <Row label="Team" value={c.team_name} />
            <Row label="Match" value={c.match_label} />
            <Row label="Total cost" value={formatRupees(c.total_paise)} />
            <Row label="Players" value={String(c.players)} />
            <Row label="Collected when made" value={formatRupees(c.collected_paise)} />
            <Row label="Made on" value={shortDateTime(c.issued_at)} />
          </Steady></dl>
          <PageNote>
            The reference number on the PDF should match the one above. Players&apos; names and payments aren&apos;t shown here;
            they&apos;re in {APP.name} for the team.
          </PageNote>
        </>
      )}
    </PlainPage>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="numerals min-w-0 break-words text-right font-semibold">{value}</dd>
    </div>
  );
}
