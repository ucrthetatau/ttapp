import type { ReactNode } from "react";

// One icon per milestone, drawn to match what it celebrates. The name shows when you hover
// (the browser's tooltip) and when you tap or focus one, which is how phones get it.
const MEDAL = (
  <>
    <circle cx="12" cy="14" r="5.5" />
    <path d="m8.5 9.5-2-6.5h4l1.5 4M15.5 9.5l2-6.5h-4l-1.5 4" />
  </>
);

export const ICONS: Record<string, ReactNode> = {
  // A star: fifty applications.
  "fifty-applications": (
    <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" />
  ),
  // A flame again for the longer streak.
  "eight-week-streak": (
    <path d="M12 3c.6 3.5 5 4.8 5 10a5 5 0 0 1-10 0c0-1.8.8-3 1.8-4 .2 1.7 1 2.6 2 2.6C10.5 8.5 11 6 12 3Z" />
  ),
  // A medal: weeks finished in a ring place.
  "gold-weeks": MEDAL,
  "silver-weeks": MEDAL,
  "bronze-weeks": MEDAL,
  // A paper plane: the first application sent.
  "first-application": <path d="M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z" />,
  // A stack: ten applications piling up.
  "ten-applications": (
    <>
      <path d="M12 3 3 8l9 5 9-5-9-5Z" />
      <path d="m3 12.5 9 5 9-5" />
    </>
  ),
  // A bullseye: twenty-five, aiming and landing them.
  "twenty-five": (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.2" />
    </>
  ),
  // A clipboard with a check: the online assessment.
  "first-assessment": (
    <>
      <rect x="5" y="4.5" width="14" height="16.5" rx="2.5" />
      <path d="M9 4.5V3.5h6v1M8.5 13l2.5 2.5 4.5-5" />
    </>
  ),
  // A speech bubble: the first interview.
  "first-interview": (
    <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5v-9Z" />
  ),
  // An award ribbon: the first offer.
  "first-offer": (
    <>
      <circle cx="12" cy="9" r="5.5" />
      <path d="m8.8 13.7-1.3 7.3 4.5-2.7 4.5 2.7-1.3-7.3" />
    </>
  ),
  // A flame: a streak that is still lit.
  "four-week-streak": (
    <path d="M12 3c.6 3.5 5 4.8 5 10a5 5 0 0 1-10 0c0-1.8.8-3 1.8-4 .2 1.7 1 2.6 2 2.6C10.5 8.5 11 6 12 3Z" />
  ),
};
