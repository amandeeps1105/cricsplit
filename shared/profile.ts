/** Profile values both apps need (the database checks them again). */

/** Stored values; "batsman" is shown as "Batter". */
export type PlayerType = "batsman" | "bowler" | "all_rounder" | "wicket_keeper";

export const PLAYER_TYPES: { value: PlayerType; label: string }[] = [
  { value: "batsman", label: "Batter" },
  { value: "bowler", label: "Bowler" },
  { value: "all_rounder", label: "All-rounder" },
  { value: "wicket_keeper", label: "Wicket-keeper" },
];

export const PLAYER_TYPE_LABEL: Record<PlayerType, string> = Object.fromEntries(
  PLAYER_TYPES.map((t) => [t.value, t.label]),
) as Record<PlayerType, string>;

/** ["bowler", "batsman"] -> "Batter, Bowler" (in a fixed order). */
export function playerTypesLabel(types: readonly string[] | null | undefined) {
  if (!types?.length) return "";
  return PLAYER_TYPES.filter((t) => types.includes(t.value)).map((t) => t.label).join(", ");
}

/** A UPI ID like name@okaxis (same rule as the database). */
export const UPI_PATTERN = /^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$/;

/** First name for greetings: "Amandeep Singh" -> "Amandeep". */
export function firstName(fullName: string | null | undefined) {
  return (fullName ?? "").trim().split(/\s+/)[0] ?? "";
}
