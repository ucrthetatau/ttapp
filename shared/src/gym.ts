// Types for the SRC gym pass (full-screen screen opened from Home). The backend signs in to
// UCR's SRC system on the member's behalf and hands back a barcode number to draw, or tells
// the app to fall back to a link out to the official UCRSRC app.

/** Response from GET /api/gym/pass. */
export type GymPassResponse =
  // A barcode number to draw, rotates every time this is asked. username is the member's own
  // saved SRC sign-in name, shown small on the Home card.
  | { status: "ready"; barcode: string; username: string }
  // No SRC username/password saved yet for this member.
  | { status: "not_connected" }
  // Saved credentials didn't work (wrong password, Duo required, account locked, SRC system
  // changed). The pass screen falls back to a link out to the official app.
  | { status: "failed"; reason: string };

/** Body for POST /api/gym/connect: save (or replace) this member's SRC username/password. */
export type GymConnectRequest = {
  username: string;
  password: string;
};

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
  | { status: "unavailable" };
