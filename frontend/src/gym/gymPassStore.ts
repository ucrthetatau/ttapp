import type { GymPassResponse } from "@ttapp/shared";
import { getGymPass } from "./api.ts";

export type GymPassState =
  { status: "loading" } | { status: "offline" } | GymPassResponse;

// One shared copy for the whole app, not per-dialog-open: lets the pass screen show whatever
// was already fetched instead of starting from "loading" every time it's opened.
let state: GymPassState = { status: "loading" };
let inFlight: Promise<void> | null = null;
const listeners = new Set<(next: GymPassState) => void>();

function setState(next: GymPassState) {
  state = next;
  for (const fn of listeners) fn(state);
}

function load(): Promise<void> {
  if (!inFlight) {
    inFlight = (async () => {
      const result = await getGymPass();
      setState(result ?? { status: "offline" });
    })().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

/** Starts loading the pass in the background, once per call site. Call this as soon as Home
 *  loads so the barcode is likely already fetched by the time the member taps the button. */
export function prefetchGymPass() {
  void load();
}

/** Forces a fresh fetch now (used while the pass screen is open, every 12s). */
export function refreshGymPass() {
  void load();
}

export function getGymPassCache(): GymPassState {
  return state;
}

export function subscribeGymPass(fn: (next: GymPassState) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
