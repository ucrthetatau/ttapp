import { STUDY_LIBRARIES } from "@ttapp/shared";
import type { StudyLibrary } from "@ttapp/shared";
import { useState } from "react";
import { useNow } from "../common/useNow.ts";
import { RefreshIcon } from "../components/icons.tsx";
import SectionTitle from "../components/SectionTitle.tsx";
import { ago, nextDays } from "../study/days.ts";
import HandoffDialog from "../study/HandoffDialog.tsx";
import type { Pick } from "../study/handoff.ts";
import StudyGrid, { StudyGridSkeleton } from "../study/StudyGrid.tsx";
import { useStudyRooms } from "../study/useStudyRooms.ts";

const LIBRARY_NAMES: Record<StudyLibrary, string> = {
  rivera: "Rivera",
  orbach: "Orbach",
};
const SAVED_LIBRARY = "studyLibrary";

// Which library this phone looked at last, so the page opens where the member left off.
function savedLibrary(): StudyLibrary {
  try {
    const saved = localStorage.getItem(SAVED_LIBRARY);
    return STUDY_LIBRARIES.find((library) => library === saved) ?? "orbach";
  } catch {
    return "orbach";
  }
}

// /productivity: for now, which group study rooms are free at Rivera and Orbach. The gym pass
// and busy status will join it later. The availability comes from the library's booking site
// (through our backend); the booking itself happens there.
export default function ProductivityPage() {
  const now = useNow();
  const days = nextDays(now);
  const [library, setLibrary] = useState<StudyLibrary>(savedLibrary);
  const [picked, setPicked] = useState(days[0]!.date);
  // If the phone was left open past midnight the picked day may have dropped off the strip.
  const date = days.find((day) => day.date === picked)?.date ?? days[0]!.date;
  const { state, refreshing, refresh } = useStudyRooms(library, date);
  // The free block just tapped, for the pop-up that carries on to the library's site.
  const [pick, setPick] = useState<Pick | null>(null);

  function chooseLibrary(next: StudyLibrary) {
    setLibrary(next);
    try {
      localStorage.setItem(SAVED_LIBRARY, next);
    } catch {
      // Private browsing can refuse storage; the choice just isn't remembered.
    }
  }

  const index = STUDY_LIBRARIES.indexOf(library);

  return (
    <main className="mx-auto max-w-2xl pt-3">
      <header className="pr-14 pl-1">
        <h1 className="text-[44px] leading-none font-bold tracking-[-0.02em] text-ink">
          Productivity
        </h1>
      </header>

      <SectionTitle>Study rooms</SectionTitle>

      {/* Rivera or Orbach, with a gold pill that slides to the chosen one. */}
      <div
        role="tablist"
        aria-label="Library"
        className="relative flex rounded-full bg-bar p-1"
      >
        <i
          aria-hidden="true"
          className="absolute top-1 bottom-1 left-1 rounded-full bg-gold-400 transition-transform duration-[350ms] ease-(--ease-out-strong) motion-reduce:transition-none"
          style={{
            width: `calc((100% - 8px) / ${STUDY_LIBRARIES.length})`,
            transform: `translateX(${index * 100}%)`,
          }}
        />
        {STUDY_LIBRARIES.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={name === library}
            onClick={() => chooseLibrary(name)}
            className={`relative z-10 min-h-11 flex-1 rounded-full text-[15px] font-bold transition-colors duration-200 ${
              name === library ? "text-maroon-900" : "text-ink/70"
            }`}
          >
            {LIBRARY_NAMES[name]}
          </button>
        ))}
      </div>

      {/* The next seven days. */}
      <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {days.map((day) => {
          const on = day.date === date;
          return (
            <button
              key={day.date}
              type="button"
              aria-pressed={on}
              onClick={() => setPicked(day.date)}
              className={`min-h-14 w-[54px] shrink-0 rounded-[18px] py-1.5 text-center transition-colors duration-200 ${
                on ? "bg-gold-400 text-maroon-900" : "bg-surface text-ink"
              }`}
            >
              <span
                className={`block text-xs font-semibold tracking-wide uppercase ${on ? "text-maroon-900" : "text-ink/70"}`}
              >
                {day.weekday}
              </span>
              <span className="block text-lg leading-tight font-bold">
                {day.dayOfMonth}
              </span>
            </button>
          );
        })}
      </div>

      {/* When the library's site was last read, and a way to ask again right now. */}
      <div className="mt-1 flex min-h-11 items-center justify-between px-1 text-sm text-ink/70">
        <span>
          {state.status === "loaded"
            ? state.data.stale
              ? "The library's site isn't answering. Showing the last copy from "
              : "Updated "
            : ""}
          {state.status === "loaded" &&
            ago(new Date(state.data.updatedAt), now)}
        </span>
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="inline-flex min-h-11 items-center gap-1.5 px-1.5 font-semibold text-gold-400 disabled:opacity-60"
        >
          <RefreshIcon
            className={`h-4 w-4 ${refreshing ? "animate-spin motion-reduce:animate-none" : ""}`}
          />
          Refresh
        </button>
      </div>

      <div className="mt-1" aria-busy={state.status === "loading"}>
        {state.status === "loading" && <StudyGridSkeleton />}
        {state.status === "error" && (
          <p role="alert" className="panel text-bad">
            {state.message}{" "}
            <a
              href="https://ucr.libcal.com/spaces"
              target="_blank"
              rel="noopener noreferrer"
              className="text-gold-400 underline underline-offset-2"
            >
              Open the library's site
            </a>
          </p>
        )}
        {state.status === "loaded" && (
          <StudyGrid rooms={state.data.rooms} onPick={setPick} />
        )}
      </div>
      <HandoffDialog pick={pick} date={date} onClose={() => setPick(null)} />
    </main>
  );
}
