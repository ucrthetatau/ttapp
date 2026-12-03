import type { GymBusyStatusResponse } from "@ttapp/shared";

/** GET /api/gym/busy. Null on a network error (shown as "No data"). */
export async function getGymBusyStatus(): Promise<GymBusyStatusResponse | null> {
  try {
    const res = await fetch("/api/gym/busy");
    if (!res.ok) return null;
    return (await res.json()) as GymBusyStatusResponse;
  } catch {
    return null;
  }
}
