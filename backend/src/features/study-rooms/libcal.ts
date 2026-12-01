import type {
  StudyLibrary,
  StudyRoom,
  StudyRoomsResponse,
} from "@ttapp/shared";

// Reads study room availability from UCR's LibCal (ucr.libcal.com), the library's booking site.
//
// This is the same call LibCal's own page makes. It is not a documented API, so it can change
// without notice: every failure is turned into LibCalError and the route answers with the last
// good copy (see getStudyRooms). It needs no sign-in, but it refuses a request that has no
// Referer from ucr.libcal.com, and a phone's browser cannot send one cross-site, which is why
// the backend does the reading and phones read the backend.

const BASE = "https://ucr.libcal.com";
// lid is LibCal's id for a library. Each library has one group, "Group Study Rooms".
const LIBRARY_IDS: Record<StudyLibrary, number> = {
  orbach: 19691,
  rivera: 19696,
};

// How long a read of the grid is reused for every member, and how long the room list (names,
// floors, seats, which almost never change) is kept. A stale copy is kept for an hour in case
// the library's site is down.
const GRID_FRESH_MS = 60 * 1000;
const GRID_KEEP_MS = 60 * 60 * 1000;
const ROOMS_FRESH_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 10 * 1000;

export class LibCalError extends Error {}

type RoomInfo = Pick<StudyRoom, "id" | "name" | "floor" | "seats">;
type RoomList = { gid: number; rooms: RoomInfo[] };

async function libcalFetch(
  path: string,
  library: StudyLibrary,
  init?: RequestInit,
): Promise<Response> {
  try {
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: {
        ...init?.headers,
        Referer: `${BASE}/spaces?lid=${LIBRARY_IDS[library]}`,
        "X-Requested-With": "XMLHttpRequest",
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new LibCalError(`LibCal answered ${res.status}`);
    return res;
  } catch (error) {
    if (error instanceof LibCalError) throw error;
    throw new LibCalError("Could not reach LibCal");
  }
}

// "Orbach 132: 1st Floor (Capacity 4)" -> name, floor, seats. A title in some other shape is
// kept whole as the name rather than dropped.
function parseTitle(id: number, title: string): RoomInfo {
  const m = /^(.+?):\s*(.+?)\s*\(Capacity (\d+)\)$/.exec(title);
  if (!m) return { id, name: title, floor: "Other", seats: 0 };
  return { id, name: m[1]!, floor: m[2]!, seats: Number(m[3]) };
}

// The library's page lists its rooms inside a script, with titles written as   escapes.
// Each room looks like: id: "eid_167608", title: "...", url: "...", eid: 167608, gid: 41381, ...
const ROOM_PATTERN =
  /id:\s*"eid_(\d+)",\s*title:\s*"([^"]+)",\s*url:\s*"[^"]*",\s*eid:\s*\d+,\s*gid:\s*(\d+)/g;

async function readRoomList(library: StudyLibrary): Promise<RoomList> {
  const res = await libcalFetch(`/spaces?lid=${LIBRARY_IDS[library]}`, library);
  const html = await res.text();
  const rooms: RoomInfo[] = [];
  let gid = 0;
  for (const m of html.matchAll(ROOM_PATTERN)) {
    let title: string;
    try {
      title = JSON.parse(`"${m[2]}"`) as string; // turns   back into a space
    } catch {
      continue;
    }
    gid = Number(m[3]);
    rooms.push(parseTitle(Number(m[1]), title));
  }
  if (rooms.length === 0) throw new LibCalError("LibCal's room list changed");
  return { gid, rooms };
}

const roomLists = new Map<StudyLibrary, { at: number; list: RoomList }>();

async function getRoomList(library: StudyLibrary): Promise<RoomList> {
  const known = roomLists.get(library);
  if (known && Date.now() - known.at < ROOMS_FRESH_MS) return known.list;
  try {
    const list = await readRoomList(library);
    roomLists.set(library, { at: Date.now(), list });
    return list;
  } catch (error) {
    if (known) return known.list; // names rarely change: an old list beats none
    throw error;
  }
}

type GridSlot = { start: string; itemId: number; className?: string };

// The next calendar day as "YYYY-MM-DD". LibCal wants a start and an end day.
function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

async function readGrid(
  library: StudyLibrary,
  gid: number,
  date: string,
): Promise<GridSlot[]> {
  const body = new URLSearchParams({
    lid: String(LIBRARY_IDS[library]),
    gid: String(gid),
    eid: "-1",
    seat: "0",
    seatId: "0",
    zone: "0",
    accessible: "0",
    powered: "0",
    start: date,
    end: nextDay(date),
    pageIndex: "0",
    pageSize: "18",
  });
  const res = await libcalFetch("/spaces/availability/grid", library, {
    method: "POST",
    body,
  });
  const json: unknown = await res.json().catch(() => null);
  const slots = (json as { slots?: unknown } | null)?.slots;
  if (!Array.isArray(slots)) throw new LibCalError("LibCal's grid changed");
  return slots as GridSlot[];
}

// "2026-12-01 07:30:00" -> "07:30"
function timeOf(start: string): string {
  return start.slice(11, 16);
}

// A room number to sort by: "Orbach 132" -> 132, so 99 comes before 132 even as text.
function roomNumber(name: string): number {
  const m = /(\d+)\D*$/.exec(name);
  return m ? Number(m[1]) : 0;
}

async function build(
  library: StudyLibrary,
  date: string,
): Promise<StudyRoomsResponse> {
  const { gid, rooms } = await getRoomList(library);
  const slots = await readGrid(library, gid, date);

  const byRoom = new Map<number, StudyRoom>();
  for (const room of rooms) byRoom.set(room.id, { ...room, slots: [] });
  for (const slot of slots) {
    // A room LibCal returns but the library's page does not list (closed, staff-only) is left out.
    const room = byRoom.get(slot.itemId);
    if (!room) continue;
    // LibCal marks a block that is taken with a class; a free block has none.
    room.slots.push({
      start: timeOf(slot.start),
      free: !slot.className,
    });
  }
  const result = [...byRoom.values()]
    .filter((room) => room.slots.length > 0)
    .sort(
      (a, b) =>
        a.floor.localeCompare(b.floor) ||
        roomNumber(a.name) - roomNumber(b.name),
    );
  for (const room of result)
    room.slots.sort((a, b) => a.start.localeCompare(b.start));

  return {
    library,
    date,
    rooms: result,
    updatedAt: new Date().toISOString(),
    stale: false,
  };
}

// One shared copy per library and day, for every member.
const copies = new Map<string, { at: number; data: StudyRoomsResponse }>();
// A read already under way, so members opening the page together cause one request, not many.
const underWay = new Map<string, Promise<StudyRoomsResponse>>();

/**
 * The availability for one library and day. Reused for a minute. If LibCal can't be read, the
 * last good copy (up to an hour old) is sent marked stale; with none, this throws LibCalError.
 */
export async function getStudyRooms(
  library: StudyLibrary,
  date: string,
): Promise<StudyRoomsResponse> {
  const key = `${library}|${date}`;
  const copy = copies.get(key);
  if (copy && Date.now() - copy.at < GRID_FRESH_MS) return copy.data;

  let pending = underWay.get(key);
  if (!pending) {
    pending = build(library, date).finally(() => underWay.delete(key));
    underWay.set(key, pending);
  }
  try {
    const data = await pending;
    copies.set(key, { at: Date.now(), data });
    return data;
  } catch (error) {
    if (copy && Date.now() - copy.at < GRID_KEEP_MS) {
      return { ...copy.data, stale: true };
    }
    throw error;
  }
}
