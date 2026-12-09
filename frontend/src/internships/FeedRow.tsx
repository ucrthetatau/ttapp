import type { FeedResponse } from "@ttapp/shared";
import { useEffect, useState } from "react";

// How often the page asks whether somebody else just applied, while it is on screen.
const CHECK_MS = 15_000;
// How often the "12s ago" text is redrawn between checks.
const TICK_MS = 5_000;
const FIRST_HOUR_S = 3600;

function agoText(seconds: number): string {
  if (seconds < 60) return `${Math.max(5, Math.round(seconds / 5) * 5)}s ago`;
  return `${Math.floor(seconds / 60)} min ago`;
}

// The one-row feed: the newest application the app noticed today. For the first hour it counts
// "12s ago", "5 min ago"; after that it says "applied today"; the server hides it at midnight
// Pacific. It shows nothing at all when there is nothing to show.
export default function FeedRow() {
  const [feed, setFeed] = useState<{ data: FeedResponse; at: number } | null>(
    null,
  );
  const [, redraw] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function check() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/internships/activity");
        if (!res.ok || cancelled) return;
        setFeed({ data: (await res.json()) as FeedResponse, at: Date.now() });
      } catch {
        // A missed check is fine: the next one tries again.
      }
    }
    void check();
    const checkTimer = window.setInterval(() => void check(), CHECK_MS);
    const tickTimer = window.setInterval(() => redraw((n) => n + 1), TICK_MS);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(checkTimer);
      window.clearInterval(tickTimer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const activity = feed?.data.activity;
  if (!feed || !activity) return null;

  const age = activity.ageSeconds + (Date.now() - feed.at) / 1000;
  const within = age < FIRST_HOUR_S;
  const what =
    activity.count === 1 ? "an internship" : `${activity.count} internships`;
  const verb = activity.name === "You" ? "just applied" : "just applied";
  const text = within
    ? `${activity.name} ${verb} to ${what}`
    : activity.count === 1
      ? `${activity.name} applied today`
      : `${activity.name} applied to ${activity.count} internships today`;

  return (
    <div
      role="status"
      className="panel mt-4 flex min-h-11 items-center justify-between gap-3 py-2"
    >
      <span className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-ink">
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full bg-gold-400"
        />
        <span className="truncate">{text}</span>
      </span>
      {within && (
        <span className="shrink-0 text-[13px] text-ink/60 tabular-nums">
          {agoText(age)}
        </span>
      )}
    </div>
  );
}
