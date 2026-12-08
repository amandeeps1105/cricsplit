import type { Metadata } from "next";
import Link from "next/link";
import { Chip, EmptyState } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { formatRupees } from "@/lib/money/split";
import { shortDate } from "@/lib/format";
import { getAdminMatches } from "@/lib/admin";
import { FilterPills, PER_PAGE, Pager, SearchBox, pageOf, withParams } from "../kit";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Matches · Admin" };

type Params = { q?: string; status?: string; team?: string; page?: string };
const STATUS = [
  { value: "all", label: "All" },
  { value: "finalized", label: "Completed" },
  { value: "draft", label: "Drafts" },
  { value: "old_drafts", label: "Old drafts" },
];
const UUID = /^[0-9a-f-]{36}$/i;

export default async function AdminMatchesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const status = STATUS.some((s) => s.value === params.status) ? params.status! : "all";
  const team = params.team && UUID.test(params.team) ? params.team : undefined;
  const q = (params.q ?? "").trim();
  const page = pageOf(params.page);
  const keep = { q: q || undefined, status: status === "all" ? undefined : status, team, page: page > 1 ? String(page) : undefined };
  const link = (change: Partial<Params>) => withParams("/admin/matches", keep, change);

  const [{ rows, total }, teamName] = await Promise.all([
    getAdminMatches(supabase, { status, team, q, page, perPage: PER_PAGE }),
    team ? supabase.from("teams").select("name").eq("id", team).maybeSingle().then((r) => (r.data?.name as string | undefined) ?? "This team") : null,
  ]);

  return (
    <>
      <h2 className="sr-only">Matches</h2>
      <SearchBox action="/admin/matches" value={q} placeholder="Search by team, opponent or ID (M-… / T-…)" keep={keep} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <FilterPills label="Status" options={STATUS} active={status} hrefFor={(v) => link({ status: v === "all" ? undefined : v, page: undefined })} />
        {teamName && (
          <Link href={link({ team: undefined, page: undefined })} aria-label={`Show every team, not just ${teamName}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-gold-soft px-3 py-1.5 text-sm font-semibold text-gold-ink">
            {teamName}
            <span aria-hidden className="text-base leading-none">×</span>
          </Link>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="No matches found">{status === "old_drafts" ? "No drafts are older than a week." : "Try another filter."}</EmptyState>
        </div>
      ) : (
        <>
          <ul className={`${ui.card} mt-4 divide-y divide-line`} aria-label="Matches">
            {rows.map((m) => (
              <li key={m.match_id}>
                <Link href={`/matches/${m.match_id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-wash">
                  <div className="w-12 shrink-0 text-center">
                    <p className="numerals font-display text-lg font-semibold leading-none">{shortDate(m.match_date).split(" ")[0]}</p>
                    <p className="text-xs font-semibold text-muted">{shortDate(m.match_date).split(" ").slice(1).join(" ")}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{m.team_name} vs {m.opponent || "TBD"}</p>
                    <p className="truncate text-xs text-muted">
                      {m.short_id ? `${m.short_id} · ` : ""}{m.players} player{m.players === 1 ? "" : "s"}
                      {m.waived ? `, ${m.waived} free` : ""}, {m.costs} cost{m.costs === 1 ? "" : "s"}
                      {m.venue ? `. ${m.venue}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="numerals text-sm font-semibold">{formatRupees(m.total_paise)}</span>
                    {m.status === "finalized" ? <Chip tone="green">Completed</Chip> : <Chip tone={m.old_draft ? "gold" : "neutral"}>{m.old_draft ? "Old draft" : "Draft"}</Chip>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pager total={total} page={page} perPage={PER_PAGE} hrefFor={(n) => link({ page: n > 1 ? String(n) : undefined })} />
        </>
      )}
    </>
  );
}
