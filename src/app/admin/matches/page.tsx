import type { Metadata } from "next";
import Link from "next/link";
import { Chip, EmptyState } from "@/components/kit";
import { Ticket, TicketStub, dateParts } from "@/components/Ticket";
import { createClient } from "@/lib/supabase/server";
import { formatRupees } from "@/lib/money/split";
import { getAdminMatches } from "@/lib/admin";
import { AdminPage } from "../frames";
import { FilterPills, OnlyTeam, PER_PAGE, Pager, SearchBox, pageOf, withParams } from "../kit";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Matches | Admin" };

type Params = { q?: string; status?: string; team?: string; page?: string };
const STATUS = [
  { value: "all", label: "All" },
  { value: "finalized", label: "Completed" },
  { value: "draft", label: "Drafts" },
  { value: "old_drafts", label: "Old Drafts" },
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

  mustAnswer();
  return (
    <AdminPage line={`${total} ${q || team || status !== "all" ? "found" : "in total"}`} title="Matches" wide>
      <SearchBox action="/admin/matches" value={q} placeholder="Search team, opponent or ID" keep={keep} />
      <div className="mt-3 space-y-3">
        <FilterPills label="Status" options={STATUS} active={status} hrefFor={(v) => link({ status: v === "all" ? undefined : v, page: undefined })} />
        {teamName && <OnlyTeam name={teamName} href={link({ team: undefined, page: undefined })} />}
      </div>

      {rows.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="No matches found">{status === "old_drafts" ? "No drafts are older than a week." : "Try another filter."}</EmptyState>
        </div>
      ) : (
        <>
          <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2" aria-label="Matches"><Steady>
            {rows.map((m) => (
              <li key={m.match_id}>
                <Link href={`/matches/${m.match_id}`} className="block transition active:scale-[0.99] [&>.ticket]:h-full">
                  <Ticket title={<>{m.team_name} <span className="text-base text-muted">vs</span> {m.opponent || "TBD"}</>}
                    stub={<TicketStub {...dateParts(m.match_date)} />}>
                    <p className="break-words">
                      {m.short_id ? `${m.short_id}, ` : ""}{m.players} player{m.players === 1 ? "" : "s"}
                      {m.waived ? `, ${m.waived} free` : ""}, {m.costs} cost{m.costs === 1 ? "" : "s"}
                      {m.venue ? `, ${m.venue}` : ""}
                    </p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-2">
                      {m.old_draft ? <Chip tone="gold">Old draft</Chip> : <span>{m.status === "finalized" ? "Completed" : "Draft"}</span>}
                      <span className="numerals text-[15px] font-semibold text-ink">{formatRupees(m.total_paise)}</span>
                    </p>
                  </Ticket>
                </Link>
              </li>
            ))}
          </Steady></ul>
          <Pager total={total} page={page} perPage={PER_PAGE} hrefFor={(n) => link({ page: n > 1 ? String(n) : undefined })} />
        </>
      )}
    </AdminPage>
  );
}
