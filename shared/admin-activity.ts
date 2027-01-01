import { formatRupees } from "./money/split";
import type { AdminActivity } from "./admin";

type Row = Record<string, unknown>;
type Tone = "neutral" | "green" | "gold" | "red";

const rupees = (v: unknown) => formatRupees(Number(v ?? 0));
const label: Record<string, string> = { upi: "UPI", cash: "cash", write_off: "write-off" };

/**
 * One activity-log entry as a plain sentence, e.g. "Approved ₹300 (UPI)".
 * Built on the server from the stored change; the raw data never reaches the browser.
 */
export function describeActivity(a: AdminActivity): { text: string; tone: Tone } {
  const d = (a.details ?? {}) as Row;
  const before = (d.before ?? null) as Row | null;
  const after = (d.after ?? null) as Row | null;
  const row = (after ?? d) as Row;

  if (a.action.startsWith("admin_") || a.action === "restore_former_player") {
    const what: Record<string, string> = {
      admin_set_captain: "Admin changed the captain",
      admin_rename_team: `Admin renamed the team to “${String(d.name ?? "")}”`,
      admin_fix_player: "Admin fixed a player's details",
      admin_merge_players: "Admin merged two accounts",
      admin_request_deletion: d.result === "deleted" ? "Admin deleted a player's account" : "Admin asked to delete a player's account",
      admin_free_number: "Admin freed a deleted number, so it can sign up again",
      admin_refresh_grades: "Admin recalculated everyone's Form",
      restore_former_player: "A returning player's history was brought back",
      admin_set_switch: d.key === "signups_open"
        ? `Admin switched ${d.on ? "on" : "off"} sign-ups for new players`
        : d.key === "last_seen_captains"
        ? `Admin switched ${d.on ? "on" : "off"} "Last seen" for captains and treasurers`
        : d.key === "advance_open" || d.key === "reverse_open" || d.key === "availability_open"
        ? `Admin switched ${d.on ? "on" : "off"} ${d.key === "advance_open" ? "paying in advance" : d.key === "reverse_open" ? "reversing payments for captains" : "Who's playing"}`
        : d.key === "one_team_only" || d.key === "give_up_open"
        ? `Admin switched ${d.on ? "on" : "off"} ${d.key === "one_team_only" ? "the one-team rule for captains and treasurers" : "giving up on dues for captains"}`
        : `Admin switched ${d.on ? "on" : "off"} ${d.key === "teams_open" ? "starting new teams" : "adding new matches"} for everyone`,
      admin_add_player: d.name ? `Admin added ${String(d.name)} to the team` : "Admin added a player to the team",
      admin_remove_player: d.name ? `Admin removed ${String(d.name)} from the team` : "Admin removed a player from the team",
      admin_match_statement: `Admin made a match PDF${d.ref ? ` (${String(d.ref)})` : ""}`,
      admin_settle_adjustment: d.counted ? `Admin settled a questioned extra cost of ${rupees(d.amount_paise)}: it counts` : `Admin cancelled a questioned extra cost of ${rupees(d.amount_paise)}`,
      admin_post_announcement: `Admin posted an announcement: “${String(d.title ?? "")}”`,
      admin_end_announcement: "Admin took an announcement down",
      admin_set_team_block: d.on ? "Admin let a player start teams again" : "Admin stopped a player starting teams",
      admin_set_default_team_max: `Admin set the players allowed per team to ${d.max} (was ${d.was})`,
      admin_answer_team_request: `Admin ${d.answer === "approved" ? "approved" : d.answer === "waitlisted" ? "said not yet to" : "declined"} a request to start “${String(d.team ?? "")}”`,
      admin_set_app_version: `Admin set the ${d.platform === "ios" ? "iPhone" : "Android"} app versions (oldest allowed ${String(d.min ?? "")}, latest ${String(d.latest ?? "")})`,
      admin_undo_contact_change: d.kind === "email" ? "Admin undid an email change" : "Admin undid a number change",
    };
    return { text: what[a.action] ?? a.action.replaceAll("_", " "), tone: "gold" };
  }
  if (a.action === "delete_team") return { text: d.name ? `Deleted the team “${String(d.name)}”` : "Deleted a team", tone: "red" };
  if (a.action === "join_link_on") return { text: "Made a team join link", tone: "neutral" };
  if (a.action === "join_link_off") return { text: "Switched off the team join link", tone: "neutral" };
  if (a.action === "availability_asked") return { text: "Asked who's playing", tone: "neutral" };
  if (a.action === "availability_cancelled") return { text: "Called off a match they asked about", tone: "neutral" };
  if (a.action === "waive") return { text: "Let a player off paying for a match", tone: "gold" };
  if (a.action === "unwaive") return { text: "Asked a player to pay for a match again", tone: "neutral" };
  if (a.action === "adjust_shares") return { text: "Changed who pays how much for a cost", tone: "neutral" };
  // A player's own UPI ID (confirmed with a WhatsApp code when changed or removed). The IDs aren't logged.
  if (a.action === "upi_added") return { text: "Added their UPI ID", tone: "neutral" };
  if (a.action === "upi_changed") return { text: "Changed their UPI ID (confirmed with a WhatsApp code)", tone: "gold" };
  if (a.action === "upi_removed") return { text: "Removed their UPI ID (confirmed with a WhatsApp code)", tone: "gold" };
  // Login changes (G2-G4). The numbers and emails aren't logged.
  if (a.action === "phone_changed") return { text: "Changed their login number (email link + new-number code)", tone: "gold" };
  if (a.action === "email_changed") return { text: "Changed their email (WhatsApp code + both email links)", tone: "gold" };
  if (a.action === "email_added") return { text: "Added an email (WhatsApp code + email link)", tone: "neutral" };

  switch (a.entity) {
    case "teams": {
      if (a.action === "insert") return { text: `Created the team “${String(row.name ?? "")}”`, tone: "green" };
      if (before && after) {
        if (before.name !== after.name) return { text: `Renamed the team to “${String(after.name)}”`, tone: "neutral" };
        if (before.captain_id !== after.captain_id) return { text: "Changed the captain", tone: "neutral" };
        if (before.treasurer_id !== after.treasurer_id) return { text: after.treasurer_id ? "Appointed a treasurer" : "Removed the treasurer", tone: "neutral" };
        if (!before.closed_at && after.closed_at) return { text: "Closed the team", tone: "neutral" };
        if (before.closed_at && !after.closed_at) return { text: "Reopened the team", tone: "neutral" };
        if (before.logo_url !== after.logo_url) return { text: "Changed the team logo", tone: "neutral" };
        if (before.auto_reminders !== after.auto_reminders)
          return { text: `Switched automatic WhatsApp reminders ${after.auto_reminders ? "on" : "off"}`, tone: "neutral" };
      }
      return { text: "Updated the team", tone: "neutral" };
    }
    case "team_members": {
      if (a.action === "insert") return { text: "Added a player", tone: "green" };
      if (before?.status === "active" && after?.status === "removed") return { text: "Removed a player", tone: "red" };
      if (before?.status === "removed" && after?.status === "active") return { text: "Added a player back", tone: "green" };
      return { text: "Updated a team member", tone: "neutral" };
    }
    case "matches": {
      const vs = row.opponent ? ` vs ${String(row.opponent)}` : "";
      if (a.action === "insert") return { text: `Created a match${vs}`, tone: "green" };
      if (a.action === "delete") return { text: `Deleted a draft match${vs}`, tone: "red" };
      if (before?.status === "draft" && after?.status === "finalized") return { text: `Finalized the match${vs}`, tone: "green" };
      if (before?.status === "finalized" && after?.status === "draft") return { text: `Reopened the match${vs}`, tone: "gold" };
      return { text: `Edited the match${vs}`, tone: "neutral" };
    }
    case "expenses": {
      // An adjustment's own cost line: the adjustment entry above says what happened.
      if (row.adjustment_id) return { text: `Adjustment on the books: ${rupees(row.amount_paise)}`, tone: "neutral" };
      const what = `${rupees(row.amount_paise)} ${String(row.category ?? "cost")}`;
      if (a.action === "insert") return { text: `Added a cost: ${what}`, tone: "neutral" };
      if (a.action === "delete") return { text: `Deleted a cost: ${what}`, tone: "red" };
      return { text: `Changed a cost: ${what}`, tone: "neutral" };
    }
    case "payments": {
      const amt = rupees(row.amount_paise);
      const how = label[String(row.method)] ?? String(row.method ?? "");
      if (a.action === "insert") {
        if (row.method === "write_off") {
          if (row.direction === "out") return { text: `Refund of ${amt} given up`, tone: "gold" };
          return row.write_off_kind === "forgive"
            ? { text: `Forgave ${amt}`, tone: "neutral" }
            : { text: `Gave up on ${amt} (counts as unpaid)`, tone: "red" };
        }
        if (row.status === "claimed") return { text: `Submitted ${amt} (${how}) for review`, tone: "neutral" };
        return { text: row.direction === "out" ? `Paid back ${amt} (${how})` : `Recorded ${amt} received (${how})`, tone: "green" };
      }
      if (before?.status === "claimed" && after?.status === "confirmed") return { text: `Approved ${amt} (${how})`, tone: "green" };
      if (after?.method === "write_off" && after?.status === "rejected") return { text: `Marked ${amt} as paid after the write-off`, tone: "green" };
      if (after?.status === "rejected" && before?.status !== "rejected")
        return { text: after.not_received ? `Marked ${amt} not received` : `Reversed ${amt}`, tone: "red" };
      if (before?.status === "rejected" && after?.status === "confirmed") return { text: `Undid the reversal of ${amt}`, tone: "gold" };
      return { text: `Updated a payment of ${amt}`, tone: "neutral" };
    }
    case "match_adjustments": {
      const amt = rupees(row.amount_paise);
      const what = row.kind === "refund" ? `a refund of ${amt}` : `an extra cost of ${amt}`;
      const why = row.reason ? `: ${String(row.reason)}` : "";
      if (a.action === "insert") {
        if (row.corrects) return { text: `Took back ${row.kind === "refund" ? `an extra cost of ${amt}` : `a refund of ${amt}`} (mistake)`, tone: "gold" };
        return row.status === "pending"
          ? { text: `Added ${what}${why}, waiting 48 hours`, tone: "gold" }
          : { text: `Added ${what}${why}`, tone: "neutral" };
      }
      if (before?.status !== after?.status) {
        if (after?.status === "counted") return { text: `${row.kind === "refund" ? "A refund" : "An extra cost"} of ${amt} now counts`, tone: "neutral" };
        if (after?.status === "cancelled") return { text: `Cancelled ${what}`, tone: "neutral" };
        if (after?.status === "corrected") return { text: `Marked ${what} as a mistake`, tone: "gold" };
        if (after?.status === "questioned") return { text: `A player questioned ${what}`, tone: "red" };
        if (after?.status === "pending") return { text: `Question withdrawn on ${what}`, tone: "neutral" };
      }
      return { text: `Updated ${what}`, tone: "neutral" };
    }
    case "adjustment_questions": {
      if (a.action === "insert") return { text: "A player questioned an extra cost", tone: "red" };
      if (!before?.answer && after?.answer) return { text: "Captain answered a question about an extra cost", tone: "neutral" };
      if (!before?.withdrawn_at && after?.withdrawn_at) return { text: "A question about an extra cost was withdrawn", tone: "neutral" };
      return { text: "Updated a question about an extra cost", tone: "neutral" };
    }
    case "money_transfers":
      return { text: `Handed over ${rupees(row.amount_paise)} of team money`, tone: "neutral" };
    default:
      return { text: `${a.action} ${a.entity}`, tone: "neutral" };
  }
}
