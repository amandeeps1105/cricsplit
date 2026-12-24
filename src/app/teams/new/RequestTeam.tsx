import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { ui } from "@/components/ui";
import { askToStartTeam } from "@/lib/actions/teams";
import { shortDateTime } from "@/lib/format";
import { HEARD, TEAM_REQUEST_LIMITS, playersLimitText, type TeamStart } from "@shared/team-requests";
import { HINTS, LIMITS } from "@shared/text-rules";

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={`${ui.card} px-6 py-[2.125rem] text-center`} role="status">
      <p className="text-lg font-[550]">{title}</p>
      <div className={`${ui.hint} mt-1.5 space-y-1.5 break-words !text-[15px]`}>{children}</div>
    </div>
  );
}

const Back = () => <Link href="/dashboard" className={`${ui.buttonGhost} mt-4`}>Back</Link>;

/** New teams start by request for now (owner, W30): where his request stands, or the form to send one. */
export function RequestTeam({ start, maxPlayers }: { start: TeamStart; maxPlayers: number }) {
  if (start.state === "pending") {
    return (
      <>
        <Notice title="Request sent">
          <p>We&apos;ve got your request to start <strong className="text-ink">{start.team_name}</strong>{start.asked_at ? `, sent ${shortDateTime(start.asked_at)}` : ""}.</p>
          <p>We&apos;ll tell you here and on WhatsApp once we&apos;ve looked at it.</p>
        </Notice>
        <Back />
      </>
    );
  }
  if (start.state === "waitlisted") {
    return (
      <>
        <Notice title="You're on our list">
          <p>We&apos;re letting teams in a few at a time. We&apos;ll message you as soon as you can start <strong className="text-ink">{start.team_name}</strong>.</p>
        </Notice>
        <Back />
      </>
    );
  }
  return (
    <div className="space-y-4">
      {start.state === "declined" && (
        <Notice title="Your last request wasn't approved">
          <p><strong className="text-ink">{start.team_name}</strong>: {start.reason}</p>
        </Notice>
      )}
      {start.problem ? (
        <>
          <Notice title="You can't send a request right now"><p>{start.problem.replace(/\.$/, "")}.</p></Notice>
          <Back />
        </>
      ) : (
        <>
          <p className={`${ui.hint} !text-[15px]`}>We&apos;re letting teams in a few at a time. Tell us about yours, and we&apos;ll message you. You&apos;ll be the captain.</p>
          <ActionForm action={askToStartTeam} className="space-y-4" keep>
            <div>
              <label htmlFor="name" className={ui.label}>Team name</label>
              <input id="name" name="name" className={ui.input} placeholder="Office XI" maxLength={LIMITS.teamName} required />
              <p className={`${ui.hint} mt-1.5`}>{HINTS.teamName}</p>
            </div>
            <div>
              <label htmlFor="city" className={ui.label}>City</label>
              <input id="city" name="city" className={ui.input} placeholder="New Delhi" maxLength={TEAM_REQUEST_LIMITS.city} autoComplete="address-level2" required />
            </div>
            <div>
              <label htmlFor="players" className={ui.label}>Roughly how many players?</label>
              <input id="players" name="players" className={ui.input} type="number" inputMode="numeric" placeholder="15"
                min={TEAM_REQUEST_LIMITS.minPlayers} aria-describedby="players-hint" required />
              <p id="players-hint" className={`${ui.hint} mt-1.5`}>{playersLimitText(maxPlayers)}.</p>
            </div>
            <div>
              <label htmlFor="heard" className={ui.label}>How did you hear about CricSplit?</label>
              <select id="heard" name="heard" className={ui.select} defaultValue="" required>
                <option value="" disabled>Choose one</option>
                {HEARD.map((h) => <option key={h.value} value={h.value}>{h.label}</option>)}
              </select>
            </div>
            <div className="pb-3 pt-2"><SubmitButton pending="Sending…">Send request</SubmitButton></div>
          </ActionForm>
        </>
      )}
    </div>
  );
}
