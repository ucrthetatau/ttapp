import type { GymBusyRoom, GymBusyStatusResponse } from "@ttapp/shared";
import { isSrcOpenNow } from "./srcHours.ts";

// Reads UCR's SRC busy-status feed: the same unofficial Connect2Concepts/Goboard service
// behind recreation.ucr.edu/live-counts, called with the account key embedded in that public
// page. Not a documented API -- UCR or the vendor can rotate the key, change the shape, or
// rate-limit it with no notice. See docs/gym-busy-status-design.md for what was verified.
//
// The feed has no literal "Weights"/"Cardio" group and covers two buildings (SRC-North and
// SRC-South); only SRC-South is shown here, matched by room name (decided after seeing the
// real response -- see the design doc). The count field used, LastCount, is a provisional
// choice: every room read 0 in CountOfParticipants during one late-night capture, with
// LastCount holding what looked like the real recent number, but this hasn't been confirmed
// against a known-busy daytime reading yet.

const URL =
  "https://goboardapi.azurewebsites.net/api/FacilityCount/GetCountsByAccount";
const FACILITY = "SRC - South";
const FETCH_TIMEOUT_MS = 10_000;
const FRESH_MS = 60 * 1000;
const KEEP_MS = 60 * 60 * 1000;
// If every tracked room's own LastUpdatedDateAndTime is older than this, treat it as a
// holiday/break closure the regular weekly schedule doesn't know about (srcHours.ts only
// has that schedule, not UCR's "Modified Hours and Closures" list, which is free text).
// Set high on purpose: one captured reading showed a room ~2 hours stale during an ordinary
// quiet evening (updates look event-driven, not on a fixed clock), so a short threshold
// would misfire on a slow night, not just a real closure.
const HOLIDAY_STALE_MS = 24 * 60 * 60 * 1000;

const GROUPS: { name: "Weights" | "Cardio"; rooms: string[] }[] = [
  {
    name: "Weights",
    rooms: [
      "Lower Weight Room",
      "Upper Weight Room",
      "Escape Fitness Functional Training Rig (Jungle Gym)",
      "Power Training Platforms",
    ],
  },
  {
    name: "Cardio",
    rooms: [
      "Treadmills",
      "Stair Masters",
      "Ellipticals",
      "Bikes",
      "Indoor Track",
    ],
  },
];

export class BusyStatusError extends Error {}

type FeedLocation = {
  LocationName: string;
  FacilityName: string;
  TotalCapacity: number;
  LastCount: number;
  IsClosed: boolean;
  LastUpdatedDateAndTime: string;
};

async function readFeed(): Promise<FeedLocation[]> {
  const key = process.env.GYM_SRC_ACCOUNT_KEY;
  if (!key) throw new BusyStatusError("GYM_SRC_ACCOUNT_KEY is not set");
  let res: Response;
  try {
    res = await fetch(`${URL}?AccountAPIKey=${key}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new BusyStatusError("Could not reach the busy-status feed");
  }
  if (!res.ok)
    throw new BusyStatusError(`Busy-status feed answered ${res.status}`);
  const json = (await res.json().catch(() => null)) as FeedLocation[] | null;
  if (!Array.isArray(json))
    throw new BusyStatusError("Busy-status feed changed shape");
  return json;
}

function build(feed: FeedLocation[]): GymBusyStatusResponse {
  const bySouthName = new Map(
    feed
      .filter((loc) => loc.FacilityName === FACILITY)
      .map((loc) => [loc.LocationName.trim(), loc] as const),
  );

  let totalCount = 0;
  let totalCapacity = 0;
  let tracked = 0;
  let closedRooms = 0; // rooms the feed itself marks closed
  let mostRecentUpdate = 0; // epoch ms of the freshest tracked room, for the holiday check below
  const groups = GROUPS.map((group) => {
    const rooms: GymBusyRoom[] = group.rooms.flatMap((name) => {
      const loc = bySouthName.get(name);
      if (!loc) return []; // the vendor renamed or removed this room
      tracked += 1;
      if (loc.IsClosed) closedRooms += 1;
      totalCount += loc.LastCount;
      totalCapacity += loc.TotalCapacity;
      // No timezone in the feed's own timestamp; treated as the server's local time, which
      // can be off by a few hours against Pacific. Fine here -- only a 24-hour threshold
      // below reads this, so a few hours of slack doesn't change the answer.
      const updatedAt = Date.parse(loc.LastUpdatedDateAndTime);
      if (!Number.isNaN(updatedAt)) {
        mostRecentUpdate = Math.max(mostRecentUpdate, updatedAt);
      }
      return [
        {
          name,
          count: loc.LastCount,
          capacity: loc.TotalCapacity,
          closed: loc.IsClosed,
        },
      ];
    });
    return { name: group.name, rooms };
  });

  // The feed itself says every tracked room is closed (a holiday the weekly hours don't know).
  if (tracked > 0 && closedRooms === tracked) return closedResponse();

  // Every tracked room's count has gone untouched for a day or more: most likely a holiday
  // or break closure the regular weekly schedule (srcHours.ts) doesn't know about.
  if (
    mostRecentUpdate > 0 &&
    Date.now() - mostRecentUpdate > HOLIDAY_STALE_MS
  ) {
    return closedResponse();
  }

  return {
    status: "ready",
    headlinePercent:
      totalCapacity > 0 ? Math.round((totalCount / totalCapacity) * 100) : null,
    groups,
    updatedAt: new Date().toISOString(),
    stale: false,
  };
}

// While closed, by the SRC's regular weekly hours: answered as closed rather than fetched, so a
// stale pre-close reading or an empty-but-"open" looking feed never gets shown as "quiet"
// when the building is actually shut. One-off holiday closures are caught only by the feed's own IsClosed flag (see build) or the
// 24-hour stale check, not by this schedule.
function closedResponse(): GymBusyStatusResponse {
  return { status: "closed" };
}

let copy: { at: number; data: GymBusyStatusResponse } | null = null;
let underWay: Promise<GymBusyStatusResponse> | null = null;

/** The busy status, shared by every member and reused for a minute. Falls back to the last
 *  good copy (up to an hour old, marked stale) if the feed can't be read; with no earlier
 *  copy, answers `{ status: "unavailable" }` instead of throwing. Answers `closed`, with no feed
 *  call at all, while the SRC is closed. */
export async function getBusyStatus(): Promise<GymBusyStatusResponse> {
  if (!isSrcOpenNow()) return closedResponse();
  if (copy && Date.now() - copy.at < FRESH_MS) return copy.data;

  if (!underWay) {
    underWay = readFeed()
      .then(build)
      .finally(() => {
        underWay = null;
      });
  }
  try {
    const data = await underWay;
    copy = { at: Date.now(), data };
    return data;
  } catch (error) {
    if (copy && Date.now() - copy.at < KEEP_MS) {
      return { ...copy.data, stale: true } as GymBusyStatusResponse;
    }
    console.error(
      "Busy status:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { status: "unavailable" };
  }
}
