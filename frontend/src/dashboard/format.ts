// Whole dollars read cleaner ($50). When there are cents, always show both digits ($1,250.50,
// never $1,250.5).
export function formatMoney(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

// What someone typed as an amount, in dollars: "85", "$62.50", "1,250". Null when it isn't one.
export function parseAmount(text: string): number | null {
  const plain = text.trim().replace(/^\$/, "").replaceAll(",", "");
  return /^\d+(\.\d{0,2})?$/.test(plain) ? Number(plain) : null;
}

// A percentage or a gap in points without a trailing ".0": 78 -> "78", 62.5 -> "62.5".
export function formatNumber(value: number): string {
  return String(Math.round(value * 10) / 10);
}

export const points = (n: number) =>
  `${formatNumber(n)} point${n === 1 ? "" : "s"}`;

// How far from the line, in words: "11 points above", "13 points below", "Right on the line".
// The line is the goal, so this says where you stand against it, never against 100%.
export function gapText(percent: number, threshold: number): string {
  const gap = Math.round((percent - threshold) * 10) / 10;
  if (gap === 0) return "Right on the line";
  return gap > 0 ? `${points(gap)} above` : `${points(-gap)} below`;
}

// The same, as one sentence for screen readers and pop-ups.
export function lineCaption(percent: number, threshold: number): string {
  const gap = Math.round((percent - threshold) * 10) / 10;
  if (gap === 0) return `Right on the ${threshold}% line`;
  return `${gapText(percent, threshold)} the ${threshold}% line`;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// "2026-12-01" -> "Dec 1". Plain text work, so no time zone can move the day. The backend
// writes the notification with the same rule, so the preview shows what members get.
export function formatDueDate(isoDate: string): string {
  const [, month, day] = isoDate.split("-").map(Number);
  return `${MONTHS[month - 1]} ${day}`;
}
