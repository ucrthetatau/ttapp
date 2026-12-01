import DetailsDialog from "../dashboard/DetailsDialog.tsx";
import { BookIcon } from "../components/icons.tsx";
import { clock, toMinutes } from "./days.ts";
import { duration, freeRun, libcalRoomUrl, longDate } from "./handoff.ts";
import type { Pick } from "./handoff.ts";

// The pop-up after tapping a free block: which room and time, how long it stays free, and the
// button that carries on to the library's own booking page. Booking happens there (it needs a
// UCR sign-in, which this app never sees).
export default function HandoffDialog({
  pick,
  date,
  onClose,
}: {
  pick: Pick | null;
  date: string;
  onClose: () => void;
}) {
  const run = pick ? freeRun(pick.room, pick.start) : null;
  const starts = pick ? clock(toMinutes(pick.start)) : "";

  return (
    <DetailsDialog
      open={pick !== null}
      title={pick ? `Book ${pick.room.name}` : "Book a study room"}
      onClose={onClose}
    >
      {pick && run && (
        <>
          <div className="flex items-center gap-3.5 pr-10">
            <span
              aria-hidden="true"
              className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gold-400 text-maroon-900"
            >
              <BookIcon className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-2xl leading-tight font-bold text-ink">
                {pick.room.name}
              </p>
              <p className="text-[15px] text-ink/70">
                {pick.room.floor}
                {pick.room.seats > 0 && ` · ${pick.room.seats} seats`}
              </p>
            </div>
          </div>

          <dl className="mt-5 divide-y divide-ink/10 rounded-2xl bg-bar px-4 text-[16px]">
            <Fact label="Date" value={longDate(date)} />
            <Fact label="Starts" value={starts} />
            <Fact
              label="Available until"
              value={`${run.until} (${duration(run.minutes)})`}
            />
          </dl>

          <a
            href={libcalRoomUrl(pick.room.id, date, pick.start)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-main mt-5 block text-center text-[17px]"
          >
            Continue on LibCal
          </a>
          <p className="mt-3 text-center text-sm text-ink/70">
            Opens on the library's site with {starts} already picked: choose an
            end time, tap Submit Times, and sign in with your UCR account.
          </p>
        </>
      )}
    </DetailsDialog>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="text-ink">{label}</dt>
      <dd className="text-right text-ink/70">{value}</dd>
    </div>
  );
}
