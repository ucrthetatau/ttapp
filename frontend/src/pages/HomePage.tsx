import { useEffect, useState } from "react";
import FeaturedSection from "../featured/FeaturedSection.tsx";
import EventsCard from "../dashboard/EventsCard.tsx";
import PostsCard from "../dashboard/PostsCard.tsx";
import StandingCard from "../dashboard/StandingCard.tsx";
import { useNow } from "../common/useNow.ts";
import { BarcodeIcon } from "../components/icons.tsx";
import GymPassScreen from "../gym/GymPassScreen.tsx";
import { prefetchGymPass } from "../gym/gymPassStore.ts";

// The dashboard: what a member needs at a glance. Each card loads on its own and shows its
// own error, so one failing (Google being down, say) never blanks the page.
export default function HomePage() {
  const now = useNow();
  const [passOpen, setPassOpen] = useState(false);

  // Starts signing in to the SRC system the moment Home loads, not when the barcode button
  // is tapped: the sign-in chain is several hops, so this is the difference between a member
  // waiting on a loading skeleton and the barcode already being there when they open it.
  useEffect(() => {
    prefetchGymPass();
  }, []);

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
      <button
        type="button"
        onClick={() => setPassOpen(true)}
        aria-label="Open SRC pass"
        // Beside the floating menu button (top-3 right-4, 44px): the gym pass lives on Home
        // only (see docs/gym-features-design.md), so it is not in Layout with the menu button.
        className="glass fixed top-3 right-[4.25rem] z-20 flex h-11 w-11 items-center justify-center rounded-full text-gold-400 transition-transform duration-150 active:scale-[0.97]"
      >
        <BarcodeIcon className="h-5 w-5" />
      </button>
      <GymPassScreen open={passOpen} onClose={() => setPassOpen(false)} />
      <FeaturedSection />
      <StandingCard />
      <EventsCard />
      <PostsCard />
    </main>
  );
}
