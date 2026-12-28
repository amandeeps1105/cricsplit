import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { Fold, OpenFromLink } from "@/components/Fold";
import { SubmitButton } from "@/components/forms";
import { SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { adminRefreshGrades } from "@/lib/actions/admin";
import { getCreationAccess } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { SPEED_SCREENS } from "@shared/admin";
import { AppSwitches } from "../AppSwitches";
import { AppVersions, type AppVersionRow } from "../AppVersions";
import { AdminPage } from "../frames";
import { TeamLimit } from "../TeamLimit";
import { TestErrorButtons } from "../TestErrorButtons";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "App switches | Admin" };

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Everything that runs the app: the switches, players per team, and (closed until needed) app versions, speed and tools. */
export default async function AdminSwitchesPage() {
  const supabase = await createClient();
  const [access, { data: teamMax }, { data: versionRows }, { data: speedRows }] = await Promise.all([
    getCreationAccess(supabase), supabase.rpc("default_team_max"),
    supabase.from("app_config").select("platform, min_supported_version, latest_version, update_message, update_url"),
    supabase.rpc("admin_nav_timings"),
  ]);
  const max = (teamMax as number | null) ?? 30;
  const speed = (speedRows ?? []) as { route: string; taps: number; typical_ms: number; slow_ms: number }[];
  mustAnswer();
  return (
    <AdminPage line="Changes work straight away" title="App Switches">
      <OpenFromLink />
      <AppSwitches oneTeamOnly={access.oneTeamOnly} giveUpOpen={access.giveUpOpen} teamsOpen={access.teamsOpen} matchesOpen={access.matchesOpen}
        signupsOpen={access.signupsOpen} lastSeenCaptains={access.lastSeenCaptains} advanceOpen={access.advanceOpen} reverseOpen={access.reverseOpen}
        availabilityOpen={access.availabilityOpen} />

      <SectionTitle><span className="normal-case">Players per Team</span></SectionTitle>
      <TeamLimit key={max} max={max} />

      <SectionTitle>More</SectionTitle>
      <div className={`${ui.card} divide-y divide-line`}><Steady>
        <Fold id="versions" group="run" title="Mobile App Versions" hint="Android and iPhone" bodyClassName="px-4 pb-4 pt-1">
          <AppVersions rows={(versionRows ?? []) as AppVersionRow[]} />
        </Fold>
        <Fold id="speed" group="run" title="Speed on Your Phone" hint="How long your taps took, last 7 days">
          <p className="text-sm text-muted">
            How long your taps took in the last 7 days, until the screen&apos;s content was there. Only your own taps are timed, on the website and in the app (&ldquo;App: …&rdquo;).
            &ldquo;Opening the app&rdquo; is from tapping the Home Screen icon until Home is showing.
          </p>
          {speed.length === 0 ? (
            <p className="mt-3 text-sm font-semibold">No taps timed yet. Use the app for a bit, then look again.</p>
          ) : (
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="pb-1.5 font-semibold">Screen</th>
                  <th className="pb-1.5 pl-3 text-right font-semibold">Taps</th>
                  <th className="pb-1.5 pl-3 text-right font-semibold">Usually</th>
                  <th className="pb-1.5 pl-3 text-right font-semibold">Slowest 1&nbsp;in&nbsp;10</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line border-t border-line"><Steady>
                {speed.map((r) => (
                  <tr key={r.route}>
                    <td className="py-1.5 pr-2">{SPEED_SCREENS[r.route] ?? r.route}</td>
                    <td className="numerals py-1.5 pl-3 text-right text-muted">{r.taps}</td>
                    <td className="numerals py-1.5 pl-3 text-right font-semibold">{seconds(r.typical_ms)}</td>
                    <td className="numerals py-1.5 text-right text-muted">{seconds(r.slow_ms)}</td>
                  </tr>
                ))}
              </Steady></tbody>
            </table>
          )}
        </Fold>
        <Fold id="tools" group="run" title="Tools" hint="Recalculate Form, test alerts">
          <ActionForm action={adminRefreshGrades} className="space-y-3" success="Form recalculated for everyone.">
            <p className="text-sm text-muted">Everyone&apos;s Form updates by itself. Use this after fixing data by hand.</p>
            <SubmitButton className={ui.buttonGhost} pending="Working…">Recalculate everyone&apos;s Form</SubmitButton>
          </ActionForm>
          <div className="mt-4 space-y-3 border-t border-line pt-4">
            <p className="text-sm text-muted">Error alerts: send a harmless test error and check it arrives in Sentry.</p>
            <TestErrorButtons />
          </div>
        </Fold>
      </Steady></div>
    </AdminPage>
  );
}
