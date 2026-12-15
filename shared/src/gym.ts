// Types for the SRC gym busy status (the pill on Home).

/** One room/area's busy reading within the headline groups. */
export type GymBusyRoom = {
  name: string;
  count: number;
  capacity: number;
  closed: boolean;
};

/** Response from GET /api/gym/busy. SRC-South only (see docs/gym-busy-status-design.md);
 *  `headlinePercent` is null when every room in both groups has zero capacity (shouldn't
 *  happen, but avoids a divide-by-zero showing as 0% busy). */
export type GymBusyStatusResponse =
  | {
      status: "ready";
      headlinePercent: number | null;
      groups: { name: "Weights" | "Cardio"; rooms: GymBusyRoom[] }[];
      updatedAt: string;
      stale: boolean;
    }
  // The SRC is shut (regular hours, a holiday the feed marks closed, or nothing updated in a day).
  | { status: "closed" }
  | { status: "unavailable" };
