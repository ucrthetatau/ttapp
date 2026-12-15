import type { Win } from "@ttapp/shared";
import { useState } from "react";
import Avatar from "../components/Avatar.tsx";
import { timeAgo } from "../posts/time.ts";
import { WIN_TEXT } from "./format.ts";

const FIRST = 5;

// The Wins feed: stages members chose to share in the last 7 days. It names the person and the
// stage, never the company. Hidden when there is nothing to show, so an empty section never
// takes up room.
export default function Wins({ wins, myId }: { wins: Win[]; myId: string }) {
  const [all, setAll] = useState(false);
  if (wins.length === 0) return null;
  const shown = all ? wins : wins.slice(0, FIRST);
  return (
    <>
      <h2 className="mt-7 mb-2.5 px-1 text-[12px] font-bold tracking-[0.14em] text-muted uppercase">
        Wins
      </h2>
      <ul className="panel space-y-1">
        {shown.map((win) => {
          const mine = win.memberId === myId;
          return (
            <li
              key={win.id}
              className="-mx-2 flex items-center gap-3 px-3 py-2"
            >
              <Avatar name={win.name} size={36} />
              <span className="min-w-0 flex-1 text-[16px] leading-snug text-ink">
                <span className="font-bold">{mine ? "You" : win.name}</span>{" "}
                {WIN_TEXT[win.stage]}
              </span>
              <span className="shrink-0 text-[13px] text-ink/60">
                {timeAgo(win.at)}
              </span>
            </li>
          );
        })}
      </ul>
      {wins.length > FIRST && (
        <button
          type="button"
          onClick={() => setAll((open) => !open)}
          className="mt-2 min-h-11 px-1 text-[15px] font-semibold text-ink underline underline-offset-2"
        >
          {all ? "Show fewer" : `Show ${wins.length - FIRST} more`}
        </button>
      )}
    </>
  );
}
