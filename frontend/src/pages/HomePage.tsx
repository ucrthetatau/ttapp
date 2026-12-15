import { useAuth } from "../auth/auth.ts";
import FeaturedSection from "../featured/FeaturedSection.tsx";
import EventsCard from "../dashboard/EventsCard.tsx";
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
  const auth = useAuth();
  const limited =
    auth.status === "signedIn" && isPotentialNewMember(auth.me.roles);
  return (
    <main className="mx-auto max-w-2xl pt-3">
      {/* A big bold title with the date under it, level with the floating menu button (fixed in
          the top-right corner, 44px tall), so the right side is kept clear of it. No greeting: the first thing after the title is what the
          chapter is featuring, then the member's standing. */}
      <header className="pr-14 pl-1">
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
      <FeaturedSection />
      {!limited && <StandingCard />}
      <EventsCard />
      {!limited && <YourWeekCard />}
    </main>
  );
}
