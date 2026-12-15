import type { GymBusyStatusResponse } from "@ttapp/shared";
import { useEffect, useRef, useState } from "react";
import { getGymBusyStatus } from "./api.ts";

export type BusyStatusState =
  { status: "loading" } | { status: "offline" } | GymBusyStatusResponse;

// The backend's own shared copy is reused for a minute (busyStatus.ts), so asking more often
// than this would only get back the same numbers.
const REFRESH_MS = 60_000;

// Coming back to the app inside this window does not ask again: the backend's copy is the same
// anyway, and flicking between tabs should not fire a request each time.
const MIN_GAP_MS = 10_000;

/**
 * Loads the busy status while `open` is true, again every minute, and again the moment the app
 * comes back to the foreground. While the app is hidden (another tab, a locked or backgrounded
 * phone) it asks for nothing: nobody can see the answer, and the next foreground load fetches a
 * fresh one.
 */
export function useBusyStatus(open: boolean): BusyStatusState {
  const [state, setState] = useState<BusyStatusState>({ status: "loading" });
  const latest = useRef(0);
  const lastLoadAt = useRef(0);

  useEffect(() => {
    if (!open) return;
    async function load() {
      const mine = ++latest.current; // an older answer never overwrites a newer one
      lastLoadAt.current = Date.now();
      const result = await getGymBusyStatus();
      if (mine !== latest.current) return;
      setState(result ?? { status: "offline" });
    }

    const visible = () => document.visibilityState === "visible";
    void load();
    const timer = setInterval(() => {
      if (visible()) void load();
    }, REFRESH_MS);
    const onVisible = () => {
      if (visible() && Date.now() - lastLoadAt.current >= MIN_GAP_MS) {
        void load();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      latest.current += 1; // an answer still in flight is dropped after unmount
    };
  }, [open]);

  return state;
}
