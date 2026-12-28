import { useQueryClient } from "@tanstack/react-query";
import type { FetchQueryOptions } from "@tanstack/react-query";
import { useEffect } from "react";
import { useLocation } from "react-router";
import { cardQuery } from "../dashboard/useCard.ts";
import { VOTING_ONLY } from "../features.ts";
import { MY_TRACKER } from "../internships/useMyTracker.ts";
import { libraryDay } from "../study/days.ts";
import { savedLibrary } from "../study/savedLibrary.ts";
import { studyRoomsQuery } from "../study/useStudyRooms.ts";
import { pastVotesQuery } from "../votes/useVotes.ts";

// How often to look whether the screen has finished loading, and so the pause before starting.
const QUIET_CHECK_MS = 1000;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

// Loads the other tabs' data while the member is reading this one, so the first tap on a tab
// has something to show. It gets out of the way:
//   - It waits until the current screen has loaded, then asks for one thing at a time.
//   - It only asks for what is missing. Keeping copies fresh is each screen's own job.
//   - It does nothing on the Votes page: when a vote opens, every phone lands there at once,
//     and the server should be answering votes.
// A Potential New Member (`limited`) only gets what their two tabs show; the backend would
// refuse the rest. It draws nothing.
export default function PrefetchTabs({ limited }: { limited: boolean }) {
  const client = useQueryClient();
  const { pathname } = useLocation();
  const paused = VOTING_ONLY || pathname === "/votes";

  useEffect(() => {
    if (paused) return;
    let cancelled = false;

    async function run() {
      do {
        await wait(QUIET_CHECK_MS);
        if (cancelled) return;
      } while (client.isFetching() > 0 || document.hidden);

      const everyone = [
        studyRoomsQuery(savedLibrary(), libraryDay(new Date())),
        cardQuery("/api/dashboard/events"),
        cardQuery("/api/featured"),
      ];
      const brothers = [
        pastVotesQuery,
        cardQuery("/api/internships/board"),
        cardQuery(MY_TRACKER),
        cardQuery("/api/dashboard/me/requirements"),
        cardQuery("/api/dashboard/me/dues"),
      ];
      for (const query of limited ? everyone : [...brothers, ...everyone]) {
        if (cancelled) return;
        // On screen already: that screen loads it, and shows its own error if it failed.
        const { queryKey } = query;
        if (client.getQueryCache().find({ queryKey })?.isActive()) continue;
        // Never throws: a failure just means that tab loads when it is opened.
        await client.prefetchQuery({
          ...(query as FetchQueryOptions),
          staleTime: Infinity,
        });
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [client, limited, paused]);

  return null;
}
