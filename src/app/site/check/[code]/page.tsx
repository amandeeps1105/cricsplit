import type { Metadata } from "next";
import { checkStatement, statementRows, VERDICT } from "@/app/check/[code]/statement";
import { SiteVerdict, Split } from "@/components/site/SiteShell";
import { Steady } from "@/components/Steady";
import { APP } from "@/config/app";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Check a match statement", robots: { index: false, follow: false } };

/** A summary only, as in the app: never player names or what anyone paid. */
export default async function SiteCheckPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const c = await checkStatement(code);
  mustAnswer();
  return (
    <Split kind="check">
      <p className="lead">Check a match statement</p>
      <h1>{c.found ? VERDICT[c.state].head : "Not Found"}</h1>
      {!c.found ? (
        <SiteVerdict tone="bad" title="Not a CricSplit statement">
          We couldn&apos;t find this statement. If you scanned it from a PDF, the PDF may not be genuine. Ask the team&apos;s captain.
        </SiteVerdict>
      ) : (
        <>
          <SiteVerdict tone={VERDICT[c.state].tone} title={VERDICT[c.state].title}>{VERDICT[c.state].body}</SiteVerdict>
          <dl><Steady>{statementRows(c).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</Steady></dl>
          <p className="under">
            The reference number on the PDF should match the one above. Players&apos; names and payments aren&apos;t shown here;
            they&apos;re in {APP.name} for the team.
          </p>
        </>
      )}
    </Split>
  );
}
