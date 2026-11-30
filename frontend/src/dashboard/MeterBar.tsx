const SEGMENTS = 10;
const GAP = 4; // px between segments
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

// Where the line sits along the bar, as CSS. The bar is 10 segments of 10% with 4px gaps, so a
// line on a boundary (80%) sits in the middle of the gap, and one inside a segment (75%) sits
// that far into the segment.
function notchLeft(threshold: number): string {
  const t = (threshold / 100) * SEGMENTS;
  const whole = Math.floor(t);
  const width = `(100% - ${(SEGMENTS - 1) * GAP}px) / ${SEGMENTS}`;
  return Number.isInteger(t)
    ? `calc(${t} * ${width} + ${t * GAP - GAP / 2}px)`
    : `calc(${t} * ${width} + ${whole * GAP}px)`;
}

// The bar for one requirement, shared by the Home card and the pop-up: ten pill segments. The
// cream notch is the line you have to stay above, so the bright gold stops at the notch and
// anything past it is shown dimmer, as surplus. `shown` is the percentage to draw: when it
// changes (0 to the real value on the first visit, or a new number later) each segment fills
// with a CSS transition, one after another, so the bar moves once and never counts through the
// values in between.
//
// Without a `threshold` there is no line: the whole fill is bright gold and no notch is drawn.
// The open vote's "answered" bar uses it that way, because turnout is not a verdict.
export function MeterBar({
  shown,
  threshold,
}: {
  shown: number;
  threshold?: number;
}) {
  const grow =
    "absolute inset-y-0 left-0 block transition-[width] duration-500 ease-(--ease-out-strong) motion-reduce:transition-none";
  const brightTo = threshold === undefined ? shown : Math.min(shown, threshold);
  return (
    <span className="relative flex" style={{ gap: GAP }}>
      {Array.from({ length: SEGMENTS }, (_, i) => {
        const reached = clamp01((shown - i * 10) / 10);
        const bright = clamp01((brightTo - i * 10) / 10);
        return (
          <span
            key={i}
            className="relative block h-3 flex-1 overflow-hidden rounded-full bg-ink/15"
          >
            <span
              className={`${grow} bg-gold-400/40`}
              style={{
                width: `${reached * 100}%`,
                transitionDelay: `${i * 40}ms`,
              }}
            />
            <span
              className={`${grow} bg-gold-400`}
              style={{
                width: `${bright * 100}%`,
                transitionDelay: `${i * 40}ms`,
              }}
            />
          </span>
        );
      })}
      {threshold !== undefined && (
        <span
          aria-hidden="true"
          className="absolute -top-1.5 -bottom-1.5 w-0.75 -translate-x-1/2 rounded-full bg-ink"
          style={{ left: notchLeft(threshold) }}
        />
      )}
    </span>
  );
}
