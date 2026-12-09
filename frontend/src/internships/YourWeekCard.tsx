import type { MyInternships } from "@ttapp/shared";
import { Link } from "react-router";
import SectionTitle from "../components/SectionTitle.tsx";
import { Skeleton } from "../components/Skeleton.tsx";
import { useCard } from "../dashboard/useCard.ts";
import { pointsText, weeksText } from "./format.ts";
import WeekBar from "./WeekBar.tsx";

// Home's "Your week": your points, streak and rank, and a way into the Leaderboard. Opening Home
// is also what re-reads your sheet, so the numbers are as fresh as your last visit. A brother
// who has not connected a sheet sees an invitation instead of a row of zeros.
export default function YourWeekCard() {
  const { state } = useCard<MyInternships>("/api/internships/me");

  let body: React.ReactNode;
  if (state.status === "loading") {
    body = (
      <div role="status" aria-label="Loading your week" className="space-y-3">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-3 w-full" />
      </div>
    );
  } else if (state.status === "error") {
    body = (
      <p role="alert" className="text-sm text-bad">
        Your week: {state.message}
      </p>
    );
  } else if (!state.data.connected) {
    body = (
      <>
        <p className="text-lg font-bold text-ink">Start your tracker</p>
        <p className="mt-1 text-[15px] text-ink/70">
          Keep your internship applications in a sheet, earn points for every
          stage, and see how the chapter is doing.
        </p>
      </>
    );
  } else {
    const me = state.data;
    body = (
      <>
        <div className="flex items-end justify-between gap-3">
          <p className="text-[44px] leading-[0.9] font-bold tracking-[-0.03em] text-ink tabular-nums">
            {me.weekPoints}
            <span className="ml-1.5 text-[17px] font-semibold tracking-normal text-ink/70">
              this week
            </span>
          </p>
          <p className="text-right text-[15px] font-medium text-ink/70">
            {me.rank !== null && (
              <span className="block font-bold text-ink">
                #{me.rank} of {me.members}
              </span>
            )}
            {pointsText(me.points)}
          </p>
        </div>
        <div className="mt-4">
          <WeekBar done={me.weekApplications} goal={me.goal} />
          <p className="mt-2 text-[15px] text-ink/70">
            {me.weekApplications} of {me.goal} applications
            {me.streak > 0 && ` · ${weeksText(me.streak)} streak`}
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <SectionTitle>Your week</SectionTitle>
      <Link
        to="/leaderboard"
        className="panel block transition-colors duration-150 active:bg-gold-tint"
      >
        {body}
      </Link>
    </>
  );
}
