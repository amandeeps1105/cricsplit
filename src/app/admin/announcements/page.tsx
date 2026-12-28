import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { Chip, SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { shortDateTime, todayIST } from "@/lib/format";
import { adminEndAnnouncement } from "@/lib/actions/admin";
import { AdminPage } from "../frames";
import { AnnouncementForm } from "./AnnouncementForm";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Announcements | Admin" };

interface Row {
  id: string; title: string; body: string; place: "both" | "landing" | "home";
  ends_at: string | null; created_at: string; ended_at: string | null; showing: boolean;
}

const WHERE = { both: "Landing page and Home", landing: "Landing page", home: "Players' Home" } as const;

export default async function AdminAnnouncementsPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_announcements");
  const rows = (data ?? []) as Row[];
  const current = rows.find((r) => r.showing);
  const past = rows.filter((r) => r !== current);

  mustAnswer();
  return (
    <AdminPage label={current ? "One showing now" : "None showing"} title="Announcements">
      {current ? (
        <section className={`${ui.card} p-[1.125rem]`} aria-label="Showing now"><Steady>
          <div className="flex items-center justify-between gap-3">
            <Chip tone="green">Showing now</Chip>
            <span className="text-[13px] text-muted">{WHERE[current.place]}{current.ends_at ? `, until ${shortDateTime(current.ends_at)}` : ""}</span>
          </div>
          <p className="mt-2 font-semibold">{current.title}</p>
          <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{current.body}</p>
          <ActionForm action={adminEndAnnouncement} className="mt-3" floating success="Announcement taken down.">
            <input type="hidden" name="id" value={current.id} />
            <SubmitButton className={`${ui.buttonGhost} !text-owe`} pending="Taking down…">Take down</SubmitButton>
          </ActionForm>
        </Steady></section>
      ) : (
        <p className={`${ui.card} p-[1.125rem] text-[15px] text-muted`}>No announcement is showing.</p>
      )}

      <SectionTitle>New Announcement</SectionTitle>
      <AnnouncementForm today={todayIST()} />

      {past.length > 0 && (
        <>
          <SectionTitle>Earlier</SectionTitle>
          <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`}><Steady>
            {past.map((r) => (
              <li key={r.id} className="py-3.5">
                <p className="font-semibold">{r.title}</p>
                <p className="mt-0.5 line-clamp-2 text-sm text-muted">{r.body}</p>
                <p className="mt-1 text-[13px] text-muted">
                  {WHERE[r.place]}. Posted {shortDateTime(r.created_at)}
                  {r.ended_at ? `, taken down ${shortDateTime(r.ended_at)}` : r.ends_at ? `, ended ${shortDateTime(r.ends_at)}` : ""}.
                </p>
              </li>
            ))}
          </Steady></ul>
        </>
      )}
    </AdminPage>
  );
}
