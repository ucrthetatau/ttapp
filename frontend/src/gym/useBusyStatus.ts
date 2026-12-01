import type { GymBusyStatusResponse } from "@ttapp/shared";
import { useEffect, useRef, useState } from "react";
import { getGymBusyStatus } from "./api.ts";

export type BusyStatusState =
  { status: "loading" } | { status: "offline" } | GymBusyStatusResponse;

// The backend's own shared copy is reused for a minute (busyStatus.ts), so asking more often
// than this would only get back the same numbers.
const REFRESH_MS = 60_000;

/** Loads the busy status while `open` is true, and again every minute until it's closed. */
export function useBusyStatus(open: boolean): BusyStatusState {
  const [state, setState] = useState<BusyStatusState>({ status: "loading" });
  const version = useRef(0);

  async function load() {
    const mine = version.current;
    const result = await getGymBusyStatus();
    if (mine !== version.current) return; // a newer request already landed
    setState(result ?? { status: "offline" });
  }

  useEffect(() => {
    if (!open) return;
    setState({ status: "loading" });
    version.current += 1;
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return state;
}
