import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { Chip, EmptyState } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { shortDateTime } from "@/lib/format";
import { adminUndoContactChange } from "@/lib/actions/admin";
import { ago } from "../kit";
import { InboxFrame } from "../InboxFrame";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Login changes | Admin" };

interface Row {
  id: number; changed_at: string; player_id: string | null; player_name: string; kind: "phone" | "email";
  old_masked: string | null; new_masked: string | null; undone_at: string | null; can_undo: boolean;
}

/**
 * Login number and email changes in the last 30 days (masked). The newest change
 * of each kind can be undone within 7 days, after checking with the player, e.g.
 * when someone took over an account. Undoing logs the player out everywhere.
 */
export default async function AdminLoginsPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_contact_changes");
  const rows = (data ?? []) as Row[];

  mustAnswer();
  return (
    <InboxFrame tab="logins">
      <h2 className="sr-only">Login changes</h2>
      <p className={`${ui.hint} mb-4 px-1.5`}>
        Number and email changes from the last 30 days. If a player says &quot;that wasn&apos;t me&quot;, check it&apos;s really them (call the old
        number, ask about their team), then undo within 7 days. Undoing puts the old number or email back and logs them out everywhere.
      </p>
      {rows.length === 0 ? (
        <EmptyState title="No login changes">Number and email changes show up here.</EmptyState>
      ) : (
        <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`} aria-label="Login changes"><Steady>
          {rows.map((r) => (
            <li key={r.id} className="space-y-2.5 py-3.5">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {r.player_name} <span className="font-normal text-muted">changed their {r.kind === "phone" ? "number" : "email"}</span>
                  </p>
                  <p className="numerals break-words text-sm text-muted">
                    {r.old_masked ?? "(wiped after 7 days)"} → {r.new_masked ?? "(wiped after 7 days)"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {r.undone_at && <Chip tone="gold">Undone</Chip>}
                  <time dateTime={r.changed_at} title={shortDateTime(r.changed_at)} className="text-[13px] text-muted">{ago(r.changed_at)}</time>
                </div>
              </div>
              {r.can_undo && (
                <ActionForm action={adminUndoContactChange} className="space-y-2">
                  <input type="hidden" name="id" value={r.id} />
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="checked" value="yes" className="mt-1" />
                    <span>I&apos;ve checked with the player that this change wasn&apos;t them.</span>
                  </label>
                  <SubmitButton className={ui.buttonSmall} pending="Undoing…">
                    Undo: back to {r.old_masked}
                  </SubmitButton>
                </ActionForm>
              )}
            </li>
          ))}
        </Steady></ul>
      )}
    </InboxFrame>
  );
}
