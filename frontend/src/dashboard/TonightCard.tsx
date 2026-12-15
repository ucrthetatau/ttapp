import type { DashboardEventsResponse } from "@ttapp/shared";
import { useNow } from "../common/useNow.ts";
import type { CardState } from "./useCard.ts";
import { countdown, endOf, startOf, startOfDay, timeOf } from "./eventTime.ts";

// The first card on Home when something is on today: the next timed event that has not ended
// yet, with when it starts and how soon. It reads the same list as the Upcoming card below (Home
// loads it once and hands it to both), so it never asks the backend for anything extra. All-day
// events, such as birthdays, never show here; they stay in the Upcoming list.
export default function TonightCard({
  state,
}: {
  state: CardState<DashboardEventsResponse>;
}) {
  const now = useNow();
  if (state.status !== "loaded") return null;
  const event = state.data.events.find(
    (e) =>
      !e.allDay && startOfDay(startOf(e)) === startOfDay(now) && endOf(e) > now,
  );
  if (!event) return null;
  const soon = countdown(event, now);
  return (
    <section
      aria-label="Today"
      className="panel mt-6 flex items-center justify-between gap-4"
    >
      <div className="min-w-0">
        <p className="text-[12px] font-bold tracking-[0.14em] text-gold-400 uppercase">
          Today, {timeOf(startOf(event))}
        </p>
        <p className="mt-1 text-[22px] leading-tight font-bold wrap-break-word text-ink">
          {event.title}
        </p>
        {event.location && (
          <p className="mt-0.5 truncate text-[15px] text-ink/70">
            {event.location}
          </p>
        )}
      </div>
      <p
        className={`shrink-0 text-[15px] font-semibold tabular-nums ${soon === "Now" ? "text-gold-400" : "text-ink/70"}`}
      >
        {soon}
      </p>
    </section>
  );
}
