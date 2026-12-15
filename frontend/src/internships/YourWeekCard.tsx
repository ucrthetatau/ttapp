import type { MyInternships } from "@ttapp/shared";
import { Link } from "react-router";
import SectionTitle from "../components/SectionTitle.tsx";
import { Skeleton } from "../components/Skeleton.tsx";
import { useCard } from "../dashboard/useCard.ts";
import WeekBar from "./WeekBar.tsx";

// Home's "Your week": how many jobs you applied to this week against your goal as one bar, and
// a way into the Leaderboard. Opening Home is also what re-reads your sheet, so the numbers are
// as fresh as your last visit. A brother who has not connected a sheet sees how far through the
// setup they are instead of a row of zeros.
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
          Count the jobs you apply to and see how the chapter is doing.
        </p>
        <p className="mt-3 text-[15px] font-semibold text-ink">
          {state.data.canCreate ? "One tap to set up" : "3 quick steps"}
        </p>
      </>
    );
  } else {
    const me = state.data;
    body = (
      <>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[17px] font-semibold text-ink">Applications</p>
          <p className="text-[15px] text-ink/70 tabular-nums">
            {me.weekApplications} of {me.goal} this week
          </p>
        </div>
        <div className="mt-3">
          <WeekBar done={me.weekApplications} goal={me.goal} />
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
