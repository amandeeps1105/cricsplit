/**
 * What people may type, the same on the website and in the app (owner, 26 Nov 2026).
 * The database decides (20261126200000_input_rules_and_double_saves.sql); these only
 * set the boxes' limits and explain the rules before anyone hits them.
 */
export const LIMITS = {
  playerName: 50,
  teamName: 40,
  opponent: 40,
  ground: 80,
  costDescription: 80,
  shortReason: 100,
  reason: 200,
  question: 300,
  announcementTitle: 80,
  announcementBody: 400,
} as const;

export const HINTS = {
  playerName: "English letters, spaces and . ' - only.",
  teamName: "English letters, numbers, spaces and . ' - only.",
  ground: "English letters, numbers, spaces and . , ' - / ( ) # & only.",
  text: "English letters, numbers and simple punctuation. No emojis.",
} as const;

const PLAYER = /^[A-Za-z][A-Za-z .'-]*$/;
const TEAM = /^[A-Za-z0-9][A-Za-z0-9 .'-]*$/;
const GROUND = /^[A-Za-z0-9][A-Za-z0-9 .,'/()#&-]*$/;
const TEXT = /^[A-Za-z0-9 \n.,'"!?:;()/&%+#₹-]*$/;

/** The same checks as the database, so a form can explain before saving. Null = fine. */
export function checkText(kind: "playerName" | "teamName" | "opponent" | "ground" | "text", value: string, max?: number): string | null {
  const v = value.trim().replace(/\s+/g, kind === "text" ? " " : " ");
  if (kind === "text") {
    if (!TEXT.test(v)) return "Only English letters, numbers and simple punctuation are allowed here (no emojis or symbols).";
    return max && v.length > max ? `Keep it to ${max} characters.` : null;
  }
  if (!v) return kind === "ground" ? "Enter the ground." : kind === "opponent" ? "Enter the opponent's name." : "Enter a name.";
  if (kind === "playerName") {
    if (!PLAYER.test(v)) return "Names can only use English letters, spaces and . ' -";
    if (v.replace(/[^A-Za-z]/g, "").length < 2) return "Enter a name that starts with a letter, at least 2 letters long.";
    if (/([.'-])\1/.test(v)) return "A name can't repeat . ' or - like that.";
    return v.length > LIMITS.playerName ? `Keep the name to ${LIMITS.playerName} characters.` : null;
  }
  if (kind === "ground") {
    if (!GROUND.test(v)) return "The ground can only use English letters, numbers, spaces and . , ' - / ( ) # &";
    return v.length > LIMITS.ground ? `Keep the ground to ${LIMITS.ground} characters.` : null;
  }
  if (!TEAM.test(v)) return `${kind === "opponent" ? "The opponent's name" : "Team names"} can only use English letters, numbers, spaces and . ' -`;
  if (!/[A-Za-z]/.test(v) || v.length < 2) return "Enter a name with at least one letter, 2 characters or more.";
  if (/([.'-])\1/.test(v)) return "A name can't repeat . ' or - like that.";
  return v.length > LIMITS.teamName ? `Keep the name to ${LIMITS.teamName} characters.` : null;
}
