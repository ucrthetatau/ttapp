import type { MyInternships } from "@ttapp/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { cardQuery, useCard } from "../dashboard/useCard.ts";

/** Your tracker as Home reads it: the sheet is re-read only when the saved copy is old. */
export const MY_TRACKER = "/api/internships/me";
/** The same, but the sheet is always re-read, which is slower. */
const MY_TRACKER_FRESH = `${MY_TRACKER}?fresh=1`;

// Your tracker for the Applications page, which re-reads your sheet every time it opens. That
// takes a moment, so Home's copy stands in until it is done.
export function useMyTracker() {
  const client = useQueryClient();
  const { state, own } = useCard<MyInternships>(MY_TRACKER_FRESH, {
    standIn: MY_TRACKER,
  });

  // Keep Home's copy in step, so going back to Home doesn't show the old numbers first.
  const latest = own && state.status === "loaded" ? state.data : null;
  useEffect(() => {
    if (latest) {
      client.setQueryData(
        cardQuery<MyInternships>(MY_TRACKER).queryKey,
        latest,
      );
    }
  }, [client, latest]);

  // Shows what a button press answered with. A read that was already on its way is dropped
  // first: it may have started before the press and would put the old numbers back.
  const show = useCallback(
    async (me: MyInternships) => {
      const { queryKey } = cardQuery<MyInternships>(MY_TRACKER_FRESH);
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(queryKey, me);
    },
    [client],
  );

  return { state, show };
}
