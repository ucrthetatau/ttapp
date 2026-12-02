import { useAuth } from "../auth/auth.ts";
import FeaturedSection from "../featured/FeaturedSection.tsx";
import EventsCard from "../dashboard/EventsCard.tsx";
import PostsCard from "../dashboard/PostsCard.tsx";
import StandingCard from "../dashboard/StandingCard.tsx";
import { useNow } from "../common/useNow.ts";
import { WeightIcon } from "../components/icons.tsx";
import { SRC_GO_URL } from "../gym/srcGoLink.ts";
import { isPotentialNewMember } from "../members/access.ts";

// The dashboard: what a member needs at a glance. Each card loads on its own and shows its
// own error, so one failing (Google being down, say) never blanks the page.
// A Potential New Member sees a limited version: just the events calendar made for them and the
// gym button (every role has it). The cards left out are not rendered at all, so the page never asks the
// backend for anything it would refuse.
export default function HomePage() {
  const now = useNow();
  const auth = useAuth();
  const limited =
    auth.status === "signedIn" && isPotentialNewMember(auth.me.roles);
  return (
    <main className="mx-auto max-w-2xl pt-3">
      {/* A big bold title with the date under it, level with the floating menu button (fixed in
          the top-right corner, 44px tall) and the gym pass button beside it, so the right side
          is kept clear of both. No greeting: the first thing after the title is what the
          chapter is featuring, then the member's standing. */}
      <header className="pr-[6.5rem] pl-1">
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
      <a
        href={SRC_GO_URL}
        target="_blank"
        rel="noreferrer"
        aria-label="Open the gym pass app"
        // Beside the floating menu button (top-3 right-4, 44px). The chapter's own barcode pass
        // is switched off (see backend permissions.ts); this opens the SRC Go app instead.
        className="glass fixed top-3 right-[4.25rem] z-20 flex h-11 w-11 items-center justify-center rounded-full text-gold-400 transition-transform duration-150 active:scale-[0.97]"
      >
        <WeightIcon className="h-8 w-8" />
      </a>
      {!limited && <FeaturedSection />}
      {!limited && <StandingCard />}
      <EventsCard />
      {!limited && <PostsCard />}
    </main>
  );
}
