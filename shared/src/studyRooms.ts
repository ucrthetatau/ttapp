// Types for the study room grid (the Productivity page). The backend reads UCR's LibCal and
// sends the app this simpler shape, so the app never talks to LibCal itself.

/** The two libraries that have group study rooms. */
export const STUDY_LIBRARIES = ["rivera", "orbach"] as const;
export type StudyLibrary = (typeof STUDY_LIBRARIES)[number];

/** One 30-minute block of one room. `start` is the library's local time, "07:30" to "23:30". */
export type StudyRoomSlot = {
  start: string;
  free: boolean;
};

/** One room with its blocks for the day. Blocks are in time order. */
export type StudyRoom = {
  id: number;
  name: string; // "Orbach 132"
  floor: string; // "1st Floor"
  seats: number; // 0 if the library did not say
  slots: StudyRoomSlot[];
};

/** Response from GET /api/study-rooms?library=orbach&date=2026-12-01. */
export type StudyRoomsResponse = {
  library: StudyLibrary;
  date: string; // "2026-12-01", the library's local day
  rooms: StudyRoom[]; // sorted by floor, then room number
  /** When the library's site was last read, as an ISO time. Shown as "updated 2 min ago". */
  updatedAt: string;
  /** True when the library's site could not be reached and this is the last good copy. */
  stale: boolean;
};
