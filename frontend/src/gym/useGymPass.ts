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
 *  `open` is true, forces a fresh fetch every 12s. `tick` bumps each time a fetch starts, so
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
    // Bumping tick here (not just on the interval) restarts the countdown bar the moment
    // the screen opens, instead of it picking up mid-countdown from a stale prefetch.
    // eslint-disable-next-line react/set-state-in-effect
    setTick((t) => t + 1);
    refreshGymPass();
    const timer = setInterval(() => {
      setTick((t) => t + 1);
      refreshGymPass();
    }, GYM_PASS_REFRESH_MS);
    return () => clearInterval(timer);
  }, [open]);

  return { state, tick, refresh };
}
