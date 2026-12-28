import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/forms";
import { Ground, GroundSheet } from "@/components/Ground";
import { COLUMN, GroundHead, PHOTO_LABEL, PHOTO_LINE, PHOTO_TITLE } from "@/components/GroundHead";
import { GroundPreload } from "@/components/GroundPreload";
import { WhatsAppIcon } from "@/components/icons";
import { PageMain } from "@/components/Steady";
import { ui } from "@/components/ui";
import { cancelAvailability } from "@/lib/actions/availability";
import { getAvailabilityQuestion, getCreationAccess } from "@/lib/data";
import { longDate, shortDateTime, todayIST } from "@/lib/format";
import { getMyProfile } from "@/lib/profile";
import { availabilityText, waLink } from "@/lib/share";
import { createClient } from "@/lib/supabase/server";
import { ANSWER_LABEL, clockTime, countAnswers, countsText, neededText } from "@shared/availability";
import { AnswerButtons, TeamAnswers } from "./Answers";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Who's playing", robots: { index: false, follow: false } };

/** Who's playing (W28): current players of the team only. Anyone else sees the same page as for a wrong link. */
export default async function PlayingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [q, access, profile, { data: hold }] = await Promise.all([
    getAvailabilityQuestion(supabase, id), getCreationAccess(supabase), getMyProfile(supabase), supabase.rpc("my_hold"),
  ]);
  if (Array.isArray(hold) && hold.length > 0) redirect("/on-hold");
  // First login from the link in the group: name and consent first, then straight back.
  if (profile && !profile.history_consent_at) redirect(`/welcome?next=${encodeURIComponent(`/playing/${id}`)}`);

  if (!q.found) {
    return (
      <>
        <GroundPreload photo="coin" />
        <Ground photo="coin" height={92.31} room={86} top={
          <GroundHead back="/dashboard" space={[85, 178]}>
            <p className={`${PHOTO_LABEL} pt-3.5`}>Who&apos;s playing</p>
            <h1 className={PHOTO_TITLE}>Nothing to see here</h1>
          </GroundHead>
        }>
          <GroundSheet>
            <PageMain className={COLUMN}>
              <div className={`${ui.card} p-6 text-center`}>
                <p className="font-semibold">This is only for the team&apos;s players, or it&apos;s no longer here.</p>
                <p className={`${ui.hint} mt-2`}>In the team? Check you&apos;re logged in with the number your captain added. If not, ask him to add you.</p>
                <Link href="/dashboard" className={`${ui.buttonGhost} mt-5`}>Go to Home</Link>
              </div>
            </PageMain>
          </GroundSheet>
        </Ground>
      </>
    );
  }

  const counts = countAnswers(q.players);
  const mine = q.players.find((p) => p.player_id === q.me);
  const open = q.state === "open";
  const past = q.match_date < todayIST();
  const canMakeMatch = open && q.is_manager && access.canCreateMatch;
  const share = waLink(availabilityText({ teamName: q.team_name, opponent: q.opponent, venue: q.venue, matchDate: q.match_date,
    startTime: q.start_time, replyBy: q.reply_by, id: q.id }));
  const canAnswer = open && (q.replies_open || q.is_captain);

  mustAnswer();
  return (
    <>
      <GroundPreload photo="coin" />
      <Ground photo="coin" height={92.31} room={86} top={
        <GroundHead back={`/teams/${q.team_id}`} space={[85, 178]}>
          <p className={`${PHOTO_LINE} pt-3.5`}>{q.team_name} vs {q.opponent}</p>
          <h1 className={PHOTO_TITLE}>{canAnswer ? "Are You Playing?" : "Who's Playing?"}</h1>
          <p className={PHOTO_LINE}>{longDate(q.match_date)}, {clockTime(q.start_time)}, <span>{q.venue}</span></p>
        </GroundHead>
      }>
        <GroundSheet>
          <PageMain className={COLUMN}>
            {q.state === "cancelled" ? (
              <p className={ui.error} role="status">The captain called this match off.</p>
            ) : q.state === "made" ? (
              <p className={ui.success} role="status">
                The match has been added, so answers are closed.{" "}
                {q.match_id && <Link href={`/matches/${q.match_id}`} className="font-semibold underline underline-offset-2">Open the match</Link>}
              </p>
            ) : q.state === "closed" ? (
              <p className={`${ui.card} px-5 py-4 text-[15px] text-muted`} role="status">This team is closed.</p>
            ) : canAnswer ? (
              <>
                <AnswerButtons question={q.id} answer={mine?.answer ?? null} />
                {mine?.by_captain && <p className={`${ui.hint} mt-2.5 text-center`}>Your captain answered {ANSWER_LABEL[mine.answer!]} for you. Tap to change it.</p>}
              </>
            ) : (
              <p className={`${ui.card} px-5 py-4 text-[15px] text-muted`} role="status">
                {mine?.answer ? `You said ${ANSWER_LABEL[mine.answer]}. ` : "You didn't reply. "}Tell your captain if that has changed: only he can change answers now.
              </p>
            )}
            <p className={`${ui.hint} mx-auto mt-3 max-w-[20rem] text-center`}>
              {q.replies_open ? `Reply by ${shortDateTime(q.reply_by)}.` : `Replies closed ${shortDateTime(q.reply_by)}.`}{open && " Nobody owes anything from this."}
            </p>

            {open && (q.is_captain || canMakeMatch) && (
              <div className="mt-5 space-y-3">
                {q.is_captain && !past && (
                  <a href={share} target="_blank" rel="noopener noreferrer" className={ui.button}>
                    <WhatsAppIcon size={20} /> Share in your group
                  </a>
                )}
                {canMakeMatch && (
                  <>
                    <Link href={`/teams/${q.team_id}/matches/new?from=${q.id}`} className={past ? ui.button : ui.buttonGhost}>Create match</Link>
                    <p className={`${ui.hint} text-center`}>Played it? This opens New match with everyone who said In already ticked.</p>
                  </>
                )}
              </div>
            )}

            <TeamAnswers question={q.id} players={q.players} me={q.me} canAnswer={open && q.is_captain}>
              <p className="numerals" data-testid="counts">{countsText(counts)}</p>
              {open && <p className="numerals">{neededText(counts.in, q.needed)}</p>}
            </TeamAnswers>

            {open && q.is_captain && (
              <div className="mt-6 flex flex-wrap items-center gap-2">
                {!past && <Link href={`/playing/${q.id}/edit`} className={ui.buttonSmall}>Change details</Link>}
                <ActionForm action={cancelAvailability} className="contents">
                  <input type="hidden" name="question" value={q.id} />
                  <ConfirmSubmit label="Call off this match" confirmLabel="Yes, call it off"
                    question={past ? "It leaves your team page." : "Your team gets a notification. This can't be undone."} />
                </ActionForm>
              </div>
            )}
          </PageMain>
        </GroundSheet>
      </Ground>
    </>
  );
}
