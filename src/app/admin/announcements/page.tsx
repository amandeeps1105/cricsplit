import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { Chip, SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { shortDateTime, todayIST } from "@/lib/format";
import { adminEndAnnouncement, adminPostAnnouncement } from "@/lib/actions/admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Announcements · Admin" };

interface Row {
  id: string; title: string; body: string; place: "both" | "landing" | "home";
  ends_at: string | null; created_at: string; ended_at: string | null; showing: boolean;
}

const PLACES = [
  { value: "both", label: "Both", hint: "Landing page and players' Home" },
  { value: "landing", label: "Landing page", hint: "People who aren't logged in" },
  { value: "home", label: "Players' Home", hint: "Logged-in players only" },
] as const;
const WHERE = { both: "Landing page and Home", landing: "Landing page", home: "Players' Home" } as const;

export default async function AdminAnnouncementsPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_announcements");
  const rows = (data ?? []) as Row[];
  const current = rows.find((r) => r.showing);
  const past = rows.filter((r) => r !== current);

  return (
    <>
      <h2 className="sr-only">Announcements</h2>

      {current ? (
        <section className={`${ui.card} p-4`} aria-label="Showing now">
          <div className="flex items-center justify-between gap-3">
            <Chip tone="green">Showing now</Chip>
            <span className="text-xs text-muted">{WHERE[current.place]}{current.ends_at ? `, until ${shortDateTime(current.ends_at)}` : ""}</span>
          </div>
          <p className="mt-2 font-semibold">{current.title}</p>
          <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{current.body}</p>
          <ActionForm action={adminEndAnnouncement} className="mt-3" floating success="Announcement taken down.">
            <input type="hidden" name="id" value={current.id} />
            <SubmitButton className={`${ui.buttonSmall} text-owe`} pending="Taking down…">Take down</SubmitButton>
          </ActionForm>
        </section>
      ) : (
        <p className={`${ui.card} p-4 text-sm text-muted`}>No announcement is showing.</p>
      )}

      <SectionTitle>New announcement</SectionTitle>
      <ActionForm action={adminPostAnnouncement} className={`${ui.card} space-y-4 p-4`} success="Posted. It shows straight away.">
        <p className="text-sm text-muted">
          Plain text, no links. It replaces the one showing now. Players can close it with ✕; a new announcement shows again.
        </p>
        <div>
          <label htmlFor="ann-title" className={ui.label}>Title</label>
          <input id="ann-title" name="title" required minLength={3} maxLength={80} className={ui.input}
            placeholder="New: Terms of Service" />
        </div>
        <div>
          <label htmlFor="ann-body" className={ui.label}>Message</label>
          <textarea id="ann-body" name="body" required minLength={3} maxLength={400} rows={4} className={ui.input}
            placeholder="We've added Terms of Service. Have a read in Profile, under Help & account." />
        </div>
        <fieldset>
          <legend className={ui.label}>Where it shows</legend>
          <div className="space-y-2">
            {PLACES.map((p) => (
              <label key={p.value} className="flex items-start gap-2.5 normal-case">
                <input type="radio" name="place" value={p.value} defaultChecked={p.value === "both"} className="mt-1" />
                <span>
                  <span className="block text-sm font-semibold">{p.label}</span>
                  <span className="block text-xs text-muted">{p.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="ann-until" className={ui.label}>Show until <span className="font-normal normal-case text-muted">(optional, to the end of that day)</span></label>
          <input id="ann-until" name="until" type="date" min={todayIST()} className={ui.input} />
        </div>
        <SubmitButton pending="Posting…">Post announcement</SubmitButton>
      </ActionForm>

      {past.length > 0 && (
        <>
          <SectionTitle>Earlier</SectionTitle>
          <ul className={`${ui.card} divide-y divide-line`}>
            {past.map((r) => (
              <li key={r.id} className="px-4 py-3">
                <p className="font-semibold">{r.title}</p>
                <p className="mt-0.5 line-clamp-2 text-sm text-muted">{r.body}</p>
                <p className="mt-1 text-xs text-muted">
                  {WHERE[r.place]}. Posted {shortDateTime(r.created_at)}
                  {r.ended_at ? `, taken down ${shortDateTime(r.ended_at)}` : r.ends_at ? `, ended ${shortDateTime(r.ends_at)}` : ""}.
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
