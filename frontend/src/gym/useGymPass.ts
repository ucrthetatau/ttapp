import { useCallback, useEffect, useState } from "react";
import type { GymPassState } from "./gymPassStore.ts";
import {
  getGymPassCache,
  refreshGymPass,
  subscribeGymPass,
} from "./gymPassStore.ts";

export type { GymPassState };

// How often the barcode itself changes (see docs/gym-features-design.md's spike), so asking
// more often than this would only get back the same number.
export const GYM_PASS_REFRESH_MS = 12_000;

/** Reads the shared gym-pass cache (see gymPassStore.ts, prefetched from Home), and while
 *  `open` is true, forces a fresh fetch every 12s, but only while the app is visible. `tick` bumps each time a fetch starts, so
 *  the countdown bar under the barcode can restart in step with it (see GymPassScreen.tsx). */
export function useGymPass(open: boolean): {
  state: GymPassState;
  tick: number;
  refresh: () => void;
} {
  const [state, setState] = useState<GymPassState>(getGymPassCache());
  const [tick, setTick] = useState(0);

  useEffect(() => subscribeGymPass(setState), []);

  const refresh = useCallback(() => {
    setTick((t) => t + 1);
    refreshGymPass();
  }, []);

  useEffect(() => {
    if (!open) return;
    let timer: ReturnType<typeof setInterval> | undefined;

    // Every fetch is a request to the SRC system on the member's own account, so we only make
    // them while the app is actually on screen. Leaving the app (switching apps, locking the
    // phone, another browser tab) stops the timer; coming back fetches once right away and
    // starts it again. Bumping tick restarts the countdown bar in step with each fetch.
    function start() {
      if (timer !== undefined) return;
      setTick((t) => t + 1);
      refreshGymPass();
      timer = setInterval(() => {
        // A saved sign-in that failed (wrong password, SRC asking for Duo) or none saved yet
        // will not fix itself, and every retry is another login attempt on the member's SRC
        // account, which is what gets accounts locked. So stop retrying on a timer; the member
        // saves a new sign-in or taps the card, and refresh() asks again.
        const { status } = getGymPassCache();
        if (status === "failed" || status === "not_connected") return;
        setTick((t) => t + 1);
        refreshGymPass();
      }, GYM_PASS_REFRESH_MS);
    }
    function stop() {
      clearInterval(timer);
      timer = undefined;
    }
    function onVisibility() {
      if (document.hidden) stop();
      else start();
    }

    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [open]);

  return { state, tick, refresh };
}
