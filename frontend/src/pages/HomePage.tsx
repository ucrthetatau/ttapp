import FeaturedSection from "../featured/FeaturedSection.tsx";
import EventsCard from "../dashboard/EventsCard.tsx";
import PostsCard from "../dashboard/PostsCard.tsx";
import StandingCard from "../dashboard/StandingCard.tsx";
import { useNow } from "../common/useNow.ts";

// The dashboard: what a member needs at a glance. Each card loads on its own and shows its
// own error, so one failing (Google being down, say) never blanks the page.
export default function HomePage() {
  const now = useNow();

  return (
    <main className="mx-auto max-w-2xl pt-3">
      {/* A big bold title with the date under it, level with the floating menu button (fixed in
          the top-right corner, 44px tall), so the right side is kept clear of it. No greeting:
          the first thing after the title is what the chapter is featuring, then the member's standing. */}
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
      </header>
      <FeaturedSection />
      <StandingCard />
      <EventsCard />
      <PostsCard />
    </main>
  );
}
