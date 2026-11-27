import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { Avatar } from "@/components/kit";
import { ui } from "@/components/ui";
import { recordPayment } from "@/lib/actions/payments";
import type { OwedPlayer } from "@/lib/data";
import { todayIST } from "@/lib/format";
import { formatRupees } from "@/lib/money/split";
import { UpiApps } from "@/components/UpiApps";

/**
 * One card per player the team owes: pay them by UPI (when we're allowed
 * their real UPI ID, i.e. we hold the money), then record it in one tap.
 */
export function PayBackList({
  teamId,
  teamName,
  owed,
  upi,
  holdingHint,
}: {
  teamId: string;
  teamName: string;
  owed: OwedPlayer[];
  /** Real UPI IDs by player id, only for the person holding the money. */
  upi: Record<string, string | null>;
  holdingHint: boolean;
}) {
  return (
    <div className="space-y-2.5">
      {owed.map((d) => {
        const id = upi[d.player_id] ?? null;
        return (
          <div key={d.player_id} className={`${ui.card} p-4`}>
            <div className="flex items-center gap-3">
              <Avatar name={d.full_name} src={d.avatar_url} size={38} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{d.full_name}</p>
                <p className="text-xs text-muted">Team owes them</p>
              </div>
              <span className="numerals text-xl font-bold text-pitch">{formatRupees(d.owed_paise)}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 pl-[50px]">
              {id && (
                <UpiApps compactLabel={`1. Pay ${formatRupees(d.owed_paise)} by UPI`}
                  payTo={d.full_name.split(" ")[0]}
                  payment={{ upiId: id, payeeName: d.full_name, amountPaise: d.owed_paise, note: `CricSplit ${teamName} refund` }} />
              )}
              <ActionForm action={recordPayment} className="contents" floating success={`Recorded: ${formatRupees(d.owed_paise)} paid back.`}>
                <input type="hidden" name="team" value={teamId} />
                <input type="hidden" name="direction" value="out" />
                <input type="hidden" name="player" value={d.player_id} />
                <input type="hidden" name="amount" value={(d.owed_paise / 100).toFixed(2)} />
                <input type="hidden" name="date" value={todayIST()} />
                <SubmitButton name="method" value="upi" className={ui.buttonSmall} pending="Saving…">
                  {id ? "2. " : ""}Mark paid by UPI
                </SubmitButton>
                <SubmitButton name="method" value="cash" className={ui.buttonSmall} pending="Saving…">
                  Paid in cash
                </SubmitButton>
              </ActionForm>
            </div>
            {!id && holdingHint && (
              <p className="mt-2 pl-[50px] text-xs text-muted">
                {d.full_name.split(" ")[0]} hasn&apos;t added a UPI ID, so pay them directly, then mark it here.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
