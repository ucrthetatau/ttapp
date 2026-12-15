import { useState } from "react";
import { useBusyStatus } from "./useBusyStatus.ts";

// How full counts as what, for the word under the percent. Four tiers, matching the four bars.
function tierOf(percent: number): { label: string; bars: number } {
  if (percent < 25) return { label: "Quiet", bars: 1 };
  if (percent < 50) return { label: "Moderate", bars: 2 };
  if (percent < 75) return { label: "Busy", bars: 3 };
  return { label: "Packed", bars: 4 };
}

// Four ascending bars, like a signal-strength icon: `filled` of them lit gold, the rest dim.
// `filled: 0` (no data, or loading) draws every bar dim.
function Bars({ filled }: { filled: number }) {
  const heights = [6, 10, 14, 18];
  return (
    <svg width="20" height="18" viewBox="0 0 20 18" aria-hidden="true">
      {heights.map((h, i) => (
        <rect
          key={i}
          x={i * 5}
          y={18 - h}
          width="3.5"
          height={h}
          rx="1"
          className={i < filled ? "fill-gold-400" : "fill-ink/20"}
        />
      ))}
    </svg>
  );
}

/** The busy status: a compact pill. While loading it holds its place with a placeholder so the
 *  header does not jump; when the feed can't be read there is nothing to say, so it renders
 *  nothing at all. While the SRC is shut it says "Closed" with dim bars. */
export default function BusyStatus({ open }: { open: boolean }) {
  const state = useBusyStatus(open);
  const [opened, setOpened] = useState(false);

  if (state.status === "offline" || state.status === "unavailable") return null;
  if (state.status === "loading") {
    return (
      <div
        className="skeleton h-8 w-28 shrink-0 rounded-full"
        aria-hidden="true"
      />
    );
  }

  const percent = state.status === "ready" ? state.headlinePercent : null;
  const tier = percent !== null ? tierOf(percent) : null;
  const label =
    state.status === "closed"
      ? "Gym \u00b7 Closed"
      : tier
        ? `Gym \u00b7 ${tier.label}`
        : "Gym \u00b7 No data";

  // Each group's own percent, for the opened pill: its rooms' counts over their capacities.
  const groups =
    state.status === "ready"
      ? state.groups.flatMap((group) => {
          const capacity = group.rooms.reduce((sum, r) => sum + r.capacity, 0);
          if (capacity === 0) return [];
          const count = group.rooms.reduce((sum, r) => sum + r.count, 0);
          return [
            { name: group.name, percent: Math.round((count / capacity) * 100) },
          ];
        })
      : [];
  const canOpen = groups.length > 0;

  return (
    <button
      type="button"
      onClick={() => canOpen && setOpened((value) => !value)}
      aria-expanded={canOpen ? opened : undefined}
      disabled={!canOpen}
      // A pill is only about 30px tall: ::before grows the tap area to 44px without changing how
      // it looks. Pressing it shrinks it slightly, like the other buttons.
      className="glass relative flex shrink-0 items-center rounded-full py-1.5 pr-3.5 pl-2.5 text-left transition-transform duration-150 ease-[cubic-bezier(0.32,0.72,0,1)] before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-[''] enabled:active:scale-[0.97] disabled:cursor-default"
    >
      <Bars filled={tier?.bars ?? 0} />
      <span className="ml-2 text-[13px] font-medium text-ink/80">{label}</span>
      <span className="pill-more" data-open={opened}>
        <span inert={!opened} className="block">
          <span className="flex gap-2 pl-2 whitespace-nowrap">
            {groups.map((group) => (
              <span
                key={group.name}
                className="border-l border-ink/20 pl-2 text-[13px] font-medium text-ink/80 tabular-nums"
              >
                {group.name} {group.percent}%
              </span>
            ))}
          </span>
        </span>
      </span>
    </button>
  );
}
