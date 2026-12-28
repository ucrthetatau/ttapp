import type { GymBusyStatusResponse } from "@ttapp/shared";
import { useQuery } from "@tanstack/react-query";
import { getGymBusyStatus } from "./api.ts";

export type BusyStatusState =
  { status: "loading" } | { status: "offline" } | GymBusyStatusResponse;

// The backend's own shared copy is reused for a minute (busyStatus.ts), so asking more often
// than this would only get back the same numbers.
const REFRESH_MS = 60_000;

// Coming back to the app or to Home inside this window does not ask again: the backend's copy
// is the same anyway, and flicking between tabs should not fire a request each time.
const MIN_GAP_MS = 10_000;

/**
 * Loads the busy status while `open` is true, again every minute, and again the moment the app
 * comes back to the foreground. While the app is hidden (another tab, a locked or backgrounded
 * phone) it asks for nothing: nobody can see the answer, and the next foreground load fetches a
 * fresh one. The last answer is kept, so coming back to Home shows it at once.
 */
export function useBusyStatus(open: boolean): BusyStatusState {
  const { data } = useQuery({
    queryKey: ["gym"],
    queryFn: async (): Promise<BusyStatusState> =>
      (await getGymBusyStatus()) ?? { status: "offline" },
    enabled: open,
    staleTime: MIN_GAP_MS,
    refetchOnMount: true, // only if older than the gap above
    refetchInterval: REFRESH_MS,
  });
  return data ?? { status: "loading" };
}
