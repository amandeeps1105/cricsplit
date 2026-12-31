import type { Metadata } from "next";
import { AlertIcon, PaidIcon } from "@/components/icons";
import { PageNote, PlainPage, Verdict } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";
import { checkStatement, statementRows, VERDICT } from "./statement";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Check a match statement", robots: { index: false, follow: false } };

/**
 * Where the QR code on a match PDF leads. Anyone can open it, without logging
 * in. It shows a summary only: never player names or what anyone paid.
 */
export default async function CheckStatementPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const c = await checkStatement(code);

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
            {statementRows(c).map(([label, value]) => <Row key={label} label={label} value={value} />)}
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
