import type { StudyLibrary, StudyRoomsResponse } from "@ttapp/shared";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { HttpError, getJson } from "../common/getJson.ts";

export type StudyRoomsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; data: StudyRoomsResponse };

// How often the grid asks our server again while the screen is open. Our server keeps one copy
// for about a minute for everybody, so asking more often would only get the same copy back.
const REFRESH_MS = 60_000;

/** One library's day. Each library and day is its own copy, so days never get mixed up. */
export function studyRoomsQuery(library: StudyLibrary, date: string) {
  return queryOptions({
    queryKey: ["study-rooms", library, date],
    queryFn: () =>
      getJson<StudyRoomsResponse>(
        `/api/study-rooms?library=${library}&date=${date}`,
      ),
  });
}

function errorText(error: Error): string {
  if (!(error instanceof HttpError)) return error.message;
  return error.status === 502
    ? "The library's booking site isn't answering right now."
    : "Couldn't load the rooms.";
}

// Loads one library's day, and again every minute while the page is visible, when the phone
// comes back to the app, and when refresh() is called. A library or day seen before shows its
// last copy (the page says how old it is) until the new one arrives; one not seen yet shows the
// loading placeholder. A refresh that fails keeps what is on screen.
export function useStudyRooms(
  library: StudyLibrary,
  date: string,
): { state: StudyRoomsState; refreshing: boolean; refresh: () => void } {
  const { data, error, isFetching, refetch } = useQuery({
    ...studyRoomsQuery(library, date),
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: "always",
  });
  const refresh = useCallback(() => void refetch(), [refetch]);

  let state: StudyRoomsState;
  if (data) state = { status: "loaded", data };
  else if (error) state = { status: "error", message: errorText(error) };
  else state = { status: "loading" };
  return { state, refreshing: isFetching, refresh };
}
