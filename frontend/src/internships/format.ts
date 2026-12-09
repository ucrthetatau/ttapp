/** "1 point" / "12 points". */
export const pointsText = (n: number) => `${n} ${n === 1 ? "point" : "points"}`;

/** "3 weeks" / "1 week". */
export const weeksText = (n: number) => `${n} ${n === 1 ? "week" : "weeks"}`;
