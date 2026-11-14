import type { Metadata } from "next";
import { Brand } from "@/components/Brand";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";
import { createClient } from "@/lib/supabase/server";
import { formatRupees } from "@/lib/money/split";
import { shortDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Check a match statement", robots: { index: false, follow: false } };

type Check =
  | { found: false }
  | { found: true; ref: string; issued_at: string; team_name: string; match_label: string; total_paise: number;
      players: number; collected_paise: number; state: "same" | "changed" | "gone" };

const VERDICT = {
  same: { title: "Genuine CricSplit statement", tone: "bg-turf text-pitch", body: "It matches our records: the match's costs and who shares them haven't changed since it was made." },
  changed: { title: "Genuine, but the match has changed since", tone: "bg-gold-soft text-gold-ink", body: "This statement was made by CricSplit, but the match's costs or players have been changed since. Ask the captain for a new one." },
  gone: { title: "Genuine, but the match no longer exists", tone: "bg-gold-soft text-gold-ink", body: "This statement was made by CricSplit, but the match has since been deleted." },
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

  return (
    <main className={ui.page}>
      <div className="space-y-6">
        <Brand />
        <h1 className={ui.h1}>Check a match statement</h1>
        {!c.found ? (
          <div className="rounded-2xl bg-owe/10 p-5 text-owe" role="status">
            <p className="font-display text-lg font-extrabold">Not a CricSplit statement</p>
            <p className="mt-1 text-sm">
              We couldn&apos;t find this statement. If you scanned it from a PDF, the PDF may not be genuine. Ask the team&apos;s captain.
            </p>
          </div>
        ) : (
          <>
            <div className={`rounded-2xl p-5 ${VERDICT[c.state].tone}`} role="status">
              <p className="font-display text-lg font-extrabold">{VERDICT[c.state].title}</p>
              <p className="mt-1 text-sm">{VERDICT[c.state].body}</p>
            </div>
            <dl className={`${ui.card} divide-y divide-line text-[15px]`}>
              <Row label="Reference" value={c.ref} />
              <Row label="Team" value={c.team_name} />
              <Row label="Match" value={c.match_label} />
              <Row label="Total cost" value={formatRupees(c.total_paise)} />
              <Row label="Players" value={String(c.players)} />
              <Row label="Collected when made" value={formatRupees(c.collected_paise)} />
              <Row label="Made on" value={shortDateTime(c.issued_at)} />
            </dl>
            <p className={ui.hint}>
              The reference number on the PDF should match the one above. Players&apos; names and payments aren&apos;t shown here;
              they&apos;re in {APP.name} for the team.
            </p>
          </>
        )}
      </div>
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-3">
      <dt className="text-muted">{label}</dt>
      <dd className="numerals text-right font-semibold">{value}</dd>
    </div>
  );
}
