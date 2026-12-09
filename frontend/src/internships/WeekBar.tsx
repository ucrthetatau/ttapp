// This week's applications against the goal: one pill segment per application in the goal,
// gold for each one sent. Goal is 1 to 25, so it stays a row of small pills.
export default function WeekBar({
  done,
  goal,
}: {
  done: number;
  goal: number;
}) {
  return (
    <div
      role="img"
      aria-label={`${done} of ${goal} applications this week`}
      className="flex gap-1"
    >
      {Array.from({ length: goal }, (_, i) => (
        <span
          key={i}
          className={`h-2 flex-1 rounded-full ${i < done ? "bg-gold-400" : "bg-ink/15"}`}
        />
      ))}
    </div>
  );
}
