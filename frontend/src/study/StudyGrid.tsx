import type { StudyRoom } from "@ttapp/shared";
import { useEffect, useRef, useState } from "react";
import type { UIEvent } from "react";
import SectionTitle from "../components/SectionTitle.tsx";
import { Skeleton } from "../components/Skeleton.tsx";
import { clock, hourLabel, toMinutes } from "./days.ts";
import type { Pick } from "./handoff.ts";

// One block is this wide; the room names stay in place on the left while the blocks scroll.
const CELL = 30; // px
const GAP = 2; // px, between two blocks inside an hour
const HOUR_GAP = 8; // px, between one hour and the next
const LABEL = 96; // px

// The rooms for one day: a card per floor (its name above the card, like the sections on Home),
// a row per room and a block per half hour, green when the room is free and dark red when it is
// taken (or not offered, such as a time already past). The blocks are grouped by the hour, with
// a wider gap between hours so a row reads as hours, not one long strip.
//
// The hours sit in a bar that stays under the top of the screen while the page scrolls, so you
// always know which time a block is. The cards scroll sideways, each on its own, so the bar and
// every card are kept at the same sideways position by hand (see syncScroll). Tapping a free
// block hands that room and time to onPick.
export default function StudyGrid({
  rooms,
  onPick,
}: {
  rooms: StudyRoom[];
  onPick: (pick: Pick) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const hours = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const hoursBox = useRef<HTMLDivElement>(null);
  // The floor whose heading the bar has reached, shown in the bar's empty left end. It changes the
  // moment the bar meets the next floor's heading, not when that floor's card arrives. Null until
  // the first heading is reached, so the name is not shown twice at the same time.
  const [passed, setPassed] = useState<string | null>(null);

  useEffect(() => {
    let frame = 0;
    function update() {
      frame = 0;
      const barBottom = bar.current?.getBoundingClientRect().bottom ?? 0;
      let current: string | null = null;
      root.current
        ?.querySelectorAll<HTMLElement>("[data-floor-title]")
        .forEach((title) => {
          if (title.getBoundingClientRect().top <= barBottom) {
            current = title.dataset.floorTitle ?? null;
          }
        });
      setPassed(current);
    }
    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [rooms]);

  // Every half hour any room offers, in order; a room missing one of them is shown as taken.
  const times = [
    ...new Set(rooms.flatMap((room) => room.slots.map((s) => s.start))),
  ].sort();
  const floors = [...new Set(rooms.map((room) => room.floor))];
  const lefts: number[] = times.map((time, index) =>
    index === 0 ? 0 : time.endsWith(":00") ? HOUR_GAP : GAP,
  );
  const width = times.length * CELL + lefts.reduce((sum, gap) => sum + gap, 0);

  // When one card is scrolled sideways, move the other cards and the hours bar to match.
  function syncScroll(event: UIEvent<HTMLDivElement>) {
    const x = event.currentTarget.scrollLeft;
    if (hours.current) hours.current.style.transform = `translateX(${-x}px)`;
    // Once the hours have slid, fade them out at the left end instead of cutting a label in half.
    if (hoursBox.current) {
      const fade =
        x > 2 ? "linear-gradient(to right, transparent, black 20px)" : "none";
      hoursBox.current.style.maskImage = fade;
      hoursBox.current.style.webkitMaskImage = fade;
    }
    root.current
      ?.querySelectorAll<HTMLElement>("[data-scroller]")
      .forEach((card) => {
        if (card.scrollLeft !== x) card.scrollLeft = x;
      });
  }

  if (rooms.length === 0) {
    return (
      <p className="panel text-ink/70">
        No rooms are open on this day. Try another day.
      </p>
    );
  }

  return (
    <div ref={root}>
      <div className="flex items-center gap-4 px-1 pb-2 text-xs text-ink/70">
        <span className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3 rounded-[4px] bg-ok-bright" />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3 rounded-[4px] bg-taken" />
          Unavailable
        </span>
      </div>

      {/* The hours. Stuck below the menu button's row while the page scrolls under it. The
          left part stays still over the room names; the hours slide with the cards. */}
      <div
        ref={bar}
        aria-hidden="true"
        className="sticky top-15 z-20 flex overflow-hidden rounded-full bg-bar/90 py-2.5 shadow-[inset_0_1px_0_rgba(251,232,198,0.12),0_8px_20px_rgba(0,0,0,0.4)] ring-1 ring-ink/10 backdrop-blur-md"
      >
        {/* The floor you are on: it fades in once that floor's heading has scrolled past. */}
        <div
          className="shrink-0 truncate pl-4 text-[13px] font-bold text-gold-400 transition-opacity duration-200 motion-reduce:transition-none"
          style={{ width: LABEL, opacity: passed ? 1 : 0 }}
        >
          {passed ?? ""}
        </div>
        <div ref={hoursBox} className="min-w-0 flex-1 overflow-hidden">
          <div ref={hours} className="flex" style={{ width }}>
            {times.map((time, index) => (
              <div
                key={time}
                className="shrink-0 text-[12px] font-semibold whitespace-nowrap text-ink"
                style={{ width: CELL, marginLeft: lefts[index] }}
              >
                {hourLabel(time, index === 0)}
              </div>
            ))}
          </div>
        </div>
      </div>

      {floors.map((floor) => (
        <section key={floor} aria-label={floor}>
          <div data-floor-title={floor}>
            <SectionTitle>{floor}</SectionTitle>
          </div>
          <div className="panel overflow-hidden px-0 py-3">
            <div
              data-scroller
              onScroll={syncScroll}
              className="overflow-x-auto scrollbar-none"
            >
              <div style={{ width: LABEL + width + 16 }}>
                {rooms
                  .filter((room) => room.floor === floor)
                  .map((room) => {
                    const free = new Map(
                      room.slots.map((s) => [s.start, s.free]),
                    );
                    return (
                      <div
                        key={room.id}
                        className="flex items-center"
                        style={{ height: 40 }}
                      >
                        <div
                          className="sticky left-0 z-10 flex h-full shrink-0 flex-col justify-center bg-surface pr-3 pl-4"
                          style={{ width: LABEL }}
                        >
                          <span className="text-[15px] leading-tight font-bold text-ink">
                            {room.name.replace(/^(Rivera|Orbach)\s+/, "")}
                          </span>
                          {room.seats > 0 && (
                            <span className="text-xs leading-tight text-ink/70">
                              {room.seats} seats
                            </span>
                          )}
                        </div>
                        <div className="flex">
                          {times.map((time, index) => {
                            const style = {
                              width: CELL,
                              marginLeft: lefts[index],
                            };
                            // A taken block (or one the library doesn't offer) does nothing.
                            if (!free.get(time)) {
                              return (
                                <div
                                  key={time}
                                  aria-hidden="true"
                                  className="h-8 shrink-0 rounded-[7px] bg-taken"
                                  style={style}
                                />
                              );
                            }
                            return (
                              <button
                                key={time}
                                type="button"
                                onClick={() => onPick({ room, start: time })}
                                aria-label={`${room.name}, ${clock(toMinutes(time))}, available`}
                                className="h-8 shrink-0 rounded-[7px] bg-ok-bright transition duration-100 hover:brightness-110 active:scale-90"
                                style={style}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}

// The grid's shape while it loads: the legend, the hours bar and a card of rows.
export function StudyGridSkeleton() {
  return (
    <div role="status" aria-label="Loading rooms">
      <Skeleton className="mb-3 ml-1 h-4 w-40" />
      <Skeleton className="h-9 w-full rounded-2xl" />
      <div className="panel mt-8 space-y-3 px-4 py-4">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="flex items-center gap-3">
            <Skeleton className="h-8 w-16 shrink-0" />
            <Skeleton className="h-8 flex-1 rounded-[7px]" />
          </div>
        ))}
      </div>
    </div>
  );
}
