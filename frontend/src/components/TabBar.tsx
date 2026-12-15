import { useEffect, useRef } from "react";
import type { ComponentType } from "react";
import { NavLink, useLocation } from "react-router";
import { useAuth } from "../auth/auth.ts";
import { VOTING_ONLY } from "../features.ts";
import { isPotentialNewMember } from "../members/access.ts";
import { BookIcon, HomeIcon, TrophyIcon, VotesIcon } from "./icons.tsx";

type Tab = {
  to: string;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  end?: boolean; // only highlight on this exact address (Home is "/", which every address starts with)
};

// The tabs along the bottom, for every signed-in member. Add one here when a screen lands
// (Links, Posts, Votes, then the dashboard; Announcements is hidden for now). A tab for a screen that doesn't exist yet would lead nowhere.
const tabs: Tab[] = [
  { to: "/", label: "Dashboard", Icon: HomeIcon, end: true },
  { to: "/leaderboard", label: "Applications", Icon: TrophyIcon },
  { to: "/votes", label: "Votes", Icon: VotesIcon },
  { to: "/productivity", label: "Productivity", Icon: BookIcon },
];

// In voting-only mode (features.ts) just the Votes tab is shown.
const brotherTabs = VOTING_ONLY
  ? tabs.filter((tab) => tab.to === "/votes")
  : tabs;

// A Potential New Member has two screens: a limited Home and Productivity.
const pnmTabs = tabs.filter(({ to }) => to === "/" || to === "/productivity");

// The same layout for the real tabs and for the copy inside the lens, so they line up exactly.
const CELL =
  "flex flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-semibold whitespace-nowrap";
// Both the lens and the content inside it travel on this transition, so they stay in step.
const TRAVEL =
  "transition-transform duration-[420ms] ease-(--ease-out-strong) motion-reduce:transition-none";

// A floating pill near the bottom of the screen: frosted glass that the page scrolls under,
// with the icon above a small label on each tab.
//
// The current tab sits under a glass "lens". Switching tabs makes the lens swell, slide across
// and settle, and the gold, slightly larger copy of the tabs inside it is moved the opposite
// way by the same amount, so each label lights up and is magnified as the lens passes over it.
// The slide is a CSS transition (tapping another tab mid-slide turns it around from where it
// is); the swell is a short Web Animation. With "Reduce Motion" on the lens just moves, with no
// slide and no swell. Real refraction (bending what is behind the glass) isn't possible in
// iPhone Safari, so this magnifies only what the lens itself holds.
export default function TabBar() {
  const { pathname } = useLocation();
  const auth = useAuth();
  const visibleTabs =
    auth.status === "signedIn" && isPotentialNewMember(auth.me.roles)
      ? pnmTabs
      : brotherTabs;
  const active = visibleTabs.findIndex(({ to, end }) =>
    end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`),
  );
  const count = visibleTabs.length;
  const place = Math.max(active, 0); // which tab the lens is over (Home if none, hidden below)

  const bubble = useRef<HTMLDivElement>(null);
  const previous = useRef(active);
  useEffect(() => {
    const from = previous.current;
    previous.current = active;
    if (from === active || from < 0 || active < 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Swell while moving, settle on arrival: up to 16% longer and 12% taller at the midpoint.
    bubble.current?.animate(
      [
        { transform: "scale(1, 1)" },
        { transform: "scale(1.16, 1.12)", offset: 0.45 },
        { transform: "scale(1, 1)" },
      ],
      { duration: 420, easing: "ease-in-out" },
    );
  }, [active]);

  return (
    // The wrapper only positions the pill and lets taps through around it.
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <nav
        aria-label="Main"
        className="glass pointer-events-auto mx-auto max-w-md rounded-full p-1.5"
      >
        <ul className="relative flex">
          {/* The real tabs: the links. They are all the quiet color; the lens lights up the
              current one. */}
          {visibleTabs.map(({ to, label, Icon, end }) => (
            <li key={to} className="flex-1">
              <NavLink
                to={to}
                end={end}
                className={`${CELL} rounded-full text-ink/70`}
              >
                <Icon />
                {label}
              </NavLink>
            </li>
          ))}
          {/* The lens: one tab wide, moved by whole tab widths. It sits over the links without
              catching taps, and is hidden on a page that has no tab (the admin pages). */}
          <li
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 transition-[transform,opacity] duration-[420ms] ease-(--ease-out-strong) motion-reduce:transition-none ${
              active < 0 ? "opacity-0" : "opacity-100"
            }`}
            style={{
              width: `${100 / count}%`,
              transform: `translateX(${place * 100}%)`,
            }}
          >
            <div
              ref={bubble}
              className="relative h-full w-full overflow-hidden rounded-full bg-ink/14 shadow-[inset_0_1px_0_rgba(251,232,198,0.28),0_4px_14px_rgba(0,0,0,0.25)]"
            >
              {/* A copy of every tab in gold, as wide as the whole bar, shifted back so the
                  copy of the tab under the lens is the one in view. */}
              <div
                className={`absolute inset-y-0 left-0 flex ${TRAVEL}`}
                style={{
                  width: `${count * 100}%`,
                  transform: `translateX(${-(place / count) * 100}%)`,
                }}
              >
                {visibleTabs.map(({ to, label, Icon }) => (
                  <div key={to} className={`${CELL} flex-1 text-gold-400`}>
                    <Icon />
                    {label}
                  </div>
                ))}
              </div>
            </div>
          </li>
        </ul>
      </nav>
    </div>
  );
}
