import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { ui } from "@/components/ui";
import { adminSetSwitch } from "@/lib/actions/admin";

const SWITCHES = [
  { key: "teams_open", title: "Anyone can start a team", hint: "Off: only you can create teams." },
  { key: "matches_open", title: "Captains can add matches", hint: "Off: only you can add matches, in your own teams." },
  { key: "signups_open", title: "New players can sign up", hint: "Off: only numbers already on CricSplit can log in." },
] as const;

/**
 * App-wide switches (the database enforces them): while off, only the admin can
 * create teams and matches, and only numbers already on CricSplit can log in.
 */
export function AppSwitches({ teamsOpen, matchesOpen, signupsOpen }: { teamsOpen: boolean; matchesOpen: boolean; signupsOpen: boolean }) {
  const value = { teams_open: teamsOpen, matches_open: matchesOpen, signups_open: signupsOpen };
  return (
    <ul className={`${ui.card} divide-y divide-line`} aria-label="App switches">
      {SWITCHES.map((s) => {
        const on = value[s.key];
        return (
          <li key={s.key}>
            <ActionForm action={adminSetSwitch} className="flex items-center gap-3 px-4 py-3.5">
              <input type="hidden" name="key" value={s.key} />
              <input type="hidden" name="on" value={on ? "0" : "1"} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{s.title}</p>
                <p className="text-xs text-muted">{on ? (s.key === "signups_open" ? "On: any number can create an account." : "On: everyone can.") : s.hint}</p>
              </div>
              <SubmitButton role="switch" aria-checked={on} aria-label={s.title} pending="Saving…"
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-60 ${on ? "bg-outfield" : "bg-line"}`}>
                <span className={`absolute h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
              </SubmitButton>
            </ActionForm>
          </li>
        );
      })}
    </ul>
  );
}
