import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { ui } from "@/components/ui";
import { adminSetDefaultTeamMax, adminSetSwitch } from "@/lib/actions/admin";

const SWITCHES = [
  { key: "teams_open", title: "Anyone can start a team", hint: "Off: people ask, and you approve each one under Team requests." },
  { key: "matches_open", title: "Captains can add matches", hint: "Off: only you can add matches, in your own teams." },
  { key: "signups_open", title: "New players can sign up", hint: "Off: only numbers already on CricSplit can log in." },
  { key: "last_seen_captains", title: "Captains and treasurers can see Last seen", hint: "Off: only you see when players last opened CricSplit." },
  { key: "advance_open", title: "Players can pay in advance", hint: "Off: nobody can pay or be recorded for more than they owe right now." },
  { key: "reverse_open", title: "Captains can reverse payments", hint: "Off: only you can reverse an approved payment; captains don't see Reverse." },
  { key: "availability_open", title: "Captains can ask who's playing", hint: "Off: nobody sees Who's playing. Nothing already asked is deleted." },
  { key: "one_team_only", title: "One team per captain or treasurer", hint: "Off: one person can run several teams." },
  { key: "give_up_open", title: "Captains can give up on dues", hint: "Off: captains can only forgive what a leaver owes." },
] as const;

const ON_TEXT: Partial<Record<(typeof SWITCHES)[number]["key"], string>> = {
  signups_open: "On: any number can create an account.",
  last_seen_captains: "On: shown on their own squad's cards (never other teams, never to players). The Privacy page says so.",
  advance_open: "On: extra money is kept as credit for the player's next matches.",
  reverse_open: "On: captains and treasurers see Reverse in Payments → History (3-week limit).",
  availability_open: "On: captains ask before a match; players answer In, Out or Maybe.",
  one_team_only: "On: captain or treasurer of one open team only. You're exempt.",
  give_up_open: "On: Give up counts as unpaid and keeps the number off CricSplit for 6 months.",
};

/**
 * App-wide switches (the database enforces them): while off, only the admin can
 * create teams and matches, and only numbers already on CricSplit can log in.
 */
export function AppSwitches({ teamsOpen, matchesOpen, signupsOpen, lastSeenCaptains, advanceOpen, reverseOpen, availabilityOpen, oneTeamOnly, giveUpOpen }: {
  teamsOpen: boolean; matchesOpen: boolean; signupsOpen: boolean; lastSeenCaptains: boolean; advanceOpen: boolean; reverseOpen: boolean; availabilityOpen: boolean;
  oneTeamOnly: boolean; giveUpOpen: boolean;
}) {
  const value = {
    teams_open: teamsOpen, matches_open: matchesOpen, signups_open: signupsOpen, last_seen_captains: lastSeenCaptains, advance_open: advanceOpen,
    reverse_open: reverseOpen, availability_open: availabilityOpen, one_team_only: oneTeamOnly, give_up_open: giveUpOpen,
  };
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
                <p className="text-xs text-muted">{on ? (ON_TEXT[s.key] ?? "On: everyone can.") : s.hint}</p>
              </div>
              <SubmitButton role="switch" aria-checked={on} aria-label={s.title} pending="Saving…"
                className={`relative inline-flex h-[1.875rem] w-[3.125rem] shrink-0 items-center rounded-full transition disabled:opacity-60 ${on ? "bg-[#1f8a57]" : "bg-muted/55"}`}>
                <span className={`absolute h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-[1.4375rem]" : "left-[0.1875rem]"}`} />
              </SubmitButton>
            </ActionForm>
          </li>
        );
      })}
    </ul>
  );
}

/** Players allowed per team (owner, 20 Dec 2026): the usual limit, for every team without its own. */
export function TeamLimit({ max }: { max: number }) {
  return (
    <ActionForm key={max} action={adminSetDefaultTeamMax} className={`${ui.card} mt-3 space-y-2 px-4 py-3.5`} success="Limit saved." floating>
      <label htmlFor="team-max" className="block font-semibold">Players allowed per team</label>
      <div className="flex gap-2">
        <input id="team-max" name="max" inputMode="numeric" maxLength={3} defaultValue={max} className={ui.input} required />
        <SubmitButton className={`${ui.buttonSmall} shrink-0 px-4`} pending="Saving…">Save</SubmitButton>
      </div>
      <p className="text-xs text-muted">
        For every team without its own limit, and for requests to start a team. Lower it and nobody is removed: bigger teams just can&apos;t add more.
      </p>
    </ActionForm>
  );
}
