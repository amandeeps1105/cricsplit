/** Who's playing (W28): the words and small sums the website uses (the app later). The database decides everything. */
export type Answer = "in" | "out" | "maybe";
export const ANSWERS: { value: Answer; label: string }[] = [
  { value: "in", label: "In" }, { value: "maybe", label: "Maybe" }, { value: "out", label: "Out" },
];
export const ANSWER_LABEL: Record<Answer, string> = { in: "In", out: "Out", maybe: "Maybe" };

/** An open question in a list (my_availability). */
export interface AvailabilityRow {
  id: string; team_id: string; team_name: string; opponent: string; venue: string; match_date: string; start_time: string;
  needed: number; reply_by: string; my_answer: Answer | null;
  in_count: number; out_count: number; maybe_count: number; waiting_count: number;
}

export interface AvailabilityPlayer {
  player_id: string; full_name: string; avatar_url: string | null; answer: Answer | null; by_captain: boolean;
}

/** One question with everyone's answer (availability_question). Not found: not his team, a wrong link, or switched off. */
export type AvailabilityQuestion =
  | { found: false }
  | {
      found: true; id: string; team_id: string; team_name: string; opponent: string; venue: string; match_date: string;
      start_time: string; needed: number; reply_by: string; replies_open: boolean; me: string;
      state: "open" | "cancelled" | "made" | "closed"; match_id: string | null; is_captain: boolean; is_manager: boolean;
      players: AvailabilityPlayer[];
    };

/** "07:30:00" → "7:30 am". */
export function clockTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** "9 In | 3 Out | 1 Maybe | 4 haven't replied" (Maybe and the last part only when there are some). */
export function countsText(c: { in: number; out: number; maybe: number; waiting: number }) {
  return [
    `${c.in} In`, `${c.out} Out`, c.maybe > 0 && `${c.maybe} Maybe`,
    c.waiting > 0 && `${c.waiting} ${c.waiting === 1 ? "hasn't" : "haven't"} replied`,
  ].filter(Boolean).join(" | ");
}

/** Maybe doesn't count towards the players needed (owner, 19 Dec 2026). */
export function neededText(inCount: number, needed: number) {
  const left = needed - inCount;
  return left > 0 ? `${left} more needed for ${needed}` : left === 0 ? `You have your ${needed}` : `${-left} more than the ${needed} needed`;
}

export function countAnswers(players: { answer: Answer | null }[]) {
  const n = (a: Answer | null) => players.filter((p) => p.answer === a).length;
  return { in: n("in"), out: n("out"), maybe: n("maybe"), waiting: n(null) };
}

/** A moment as the phone's date-and-time box wants it, in Indian time: "2026-12-25T20:00". */
export function istInput(at: Date) {
  return new Date(at.getTime() + 5.5 * 3600_000).toISOString().slice(0, 16);
}

/** "2026-12-25T20:00" typed in Indian time → a moment, or null if it isn't one. */
export function fromIstInput(v: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const d = new Date(`${v}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Suggested reply-by: 8 pm the evening before; if that has passed, 2 hours before the start; if that has too, the start. */
export function suggestedReplyBy(date: string, time: string, now = new Date()): string {
  const start = fromIstInput(`${date}T${time.slice(0, 5)}`);
  if (!start) return "";
  const s = new Date(start);
  const eveBefore = new Date(new Date(`${date}T20:00:00+05:30`).getTime() - 24 * 3600_000);
  const twoHours = new Date(s.getTime() - 2 * 3600_000);
  return istInput(eveBefore > now ? eveBefore : twoHours > now ? twoHours : s);
}
