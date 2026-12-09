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
