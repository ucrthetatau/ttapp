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

/** The busy status: a compact pill, sitting beside the "SRC pass" title rather than under
 *  the barcode. Shows "No data" (bars dim) rather than disappearing when the feed can't be
 *  read, same as the reference widget's own empty state. */
export default function BusyStatus({ open }: { open: boolean }) {
  const state = useBusyStatus(open);

  const loaded = state.status === "ready";
  const percent = loaded ? state.headlinePercent : null;
  const tier = percent !== null ? tierOf(percent) : null;

  return (
    <div className="glass flex shrink-0 items-center gap-2 rounded-full py-1.5 pr-3.5 pl-2.5">
      <Bars filled={tier?.bars ?? 0} />
      <p className="text-[13px] font-medium text-ink/80">
        {percent === null ? "No data" : `${percent}% · ${tier!.label}`}
      </p>
    </div>
  );
}
