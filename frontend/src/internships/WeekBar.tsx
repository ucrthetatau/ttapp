// This week's applications against the weekly goal: one line that fills gold as the week's
// applications are sent, and is full when the goal is met.
export default function WeekBar({
  done,
  goal,
}: {
  done: number;
  goal: number;
}) {
  const filled = Math.min(100, Math.round((done / goal) * 100));
  return (
    <div
      role="img"
      aria-label={`${done} of ${goal} applications this week`}
      className="h-2 overflow-hidden rounded-full bg-ink/15"
    >
      <div
        className="h-full rounded-full bg-gold-400 transition-[width] duration-300"
        style={{ width: `${filled}%` }}
      />
    </div>
  );
}
