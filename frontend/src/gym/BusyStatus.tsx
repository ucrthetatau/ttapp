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
      ? "Closed"
      : percent === null
        ? "No data"
        : `${percent}% \u00b7 ${tier!.label}`;

  return (
    <div className="glass flex shrink-0 items-center gap-2 rounded-full py-1.5 pr-3.5 pl-2.5">
      <Bars filled={tier?.bars ?? 0} />
      <p className="text-[13px] font-medium text-ink/80">{label}</p>
    </div>
  );
}
