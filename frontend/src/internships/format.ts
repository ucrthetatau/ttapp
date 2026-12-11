/** "12 applied": the number always carries its unit. */
export const appliedText = (n: number) => `${n} applied`;

/** "3 weeks" / "1 week". */
export const weeksText = (n: number) => `${n} ${n === 1 ? "week" : "weeks"}`;

/** What a win says, after the name: "got an interview". */
export const WIN_TEXT = {
  assessment: "got an online assessment",
  interview: "got an interview",
  offer: "got an offer",
} as const;

/** "Jordan Lee" becomes "Jordan L."; middle names are skipped; one-word names stay as they are. */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return parts[0] ?? "";
  return `${parts[0]} ${parts[parts.length - 1]?.[0]?.toUpperCase() ?? ""}.`;
}
