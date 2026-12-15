import { useAuth } from "../auth/auth.ts";
import FeaturedSection from "../featured/FeaturedSection.tsx";
import type { DashboardEventsResponse } from "@ttapp/shared";
import EventsCard from "../dashboard/EventsCard.tsx";
import TonightCard from "../dashboard/TonightCard.tsx";
import { useCard } from "../dashboard/useCard.ts";
import YourWeekCard from "../internships/YourWeekCard.tsx";
import StandingCard from "../dashboard/StandingCard.tsx";
import { useNow } from "../common/useNow.ts";
import BusyStatus from "../gym/BusyStatus.tsx";
import { isPotentialNewMember } from "../members/access.ts";

// The dashboard: what a member needs at a glance. Each card loads on its own and shows its
// own error, so one failing (Google being down, say) never blanks the page.
// A Potential New Member sees a limited version: just Featured (look only) and the events calendar made for them. The
// cards left out are not rendered at all, so the page never asks the backend for anything it
// would refuse.
export default function HomePage() {
  const now = useNow();
  // Loaded once for the Today card and the Upcoming card.
  const events = useCard<DashboardEventsResponse>("/api/dashboard/events");
  const auth = useAuth();
  const limited =
    auth.status === "signedIn" && isPotentialNewMember(auth.me.roles);
  return (
    <main className="mx-auto max-w-2xl pt-3">
      {/* A big bold title with the date and the gym pill under it. No greeting. Below it, what
          needs the member comes first (their standing, then their week), then what is coming up,
          and last what the chapter is featuring. */}
      <header className="pl-1">
        <h1 className="text-[44px] leading-none font-bold tracking-[-0.02em] text-ink">
          Today
        </h1>
        <p className="mt-2 text-[17px] text-ink/70">
          {now.toLocaleDateString(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </p>
        <div className="mt-3 flex">
          <BusyStatus open />
        </div>
      </header>
      <TonightCard state={events.state} />
      {!limited && <StandingCard />}
      {!limited && <YourWeekCard />}
      <EventsCard state={events.state} />
      <FeaturedSection />
    </main>
  );
}
