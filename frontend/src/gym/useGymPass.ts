import type { GymPassResponse } from "@ttapp/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { getGymPass } from "./api.ts";

export type GymPassState =
  { status: "loading" } | { status: "offline" } | GymPassResponse;

// How often the barcode itself changes (see docs/gym-features-design.md's spike), so asking
// more often than this would only get back the same number.
export const GYM_PASS_REFRESH_MS = 12_000;

/** Loads the pass while `open` is true, and again every 12s until it's closed. `tick` bumps
 *  each time a fetch starts, so the countdown bar under the barcode can restart in step with
 *  it (see GymPassScreen.tsx). */
export function useGymPass(open: boolean): {
  state: GymPassState;
  tick: number;
  refresh: () => void;
} {
  const [state, setState] = useState<GymPassState>({ status: "loading" });
  const [tick, setTick] = useState(0);
  const version = useRef(0);
  const refresh = useCallback(() => {
    version.current += 1;
    setTick((t) => t + 1);
    void load();
  }, []);

  async function load() {
    const mine = version.current;
    const result = await getGymPass();
    if (mine !== version.current) return; // a newer request already landed
    setState(result ?? { status: "offline" });
  }

  useEffect(() => {
    if (!open) return;
    setState({ status: "loading" });
    version.current += 1;
    setTick((t) => t + 1);
    void load();
    const timer = setInterval(() => {
      setTick((t) => t + 1);
      void load();
    }, GYM_PASS_REFRESH_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return { state, tick, refresh };
}
