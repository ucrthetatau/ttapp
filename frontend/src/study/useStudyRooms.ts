import type { StudyLibrary, StudyRoomsResponse } from "@ttapp/shared";
import { useCallback, useEffect, useState } from "react";

export type StudyRoomsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; data: StudyRoomsResponse };

// How often the grid asks our server again while the screen is open. Our server keeps one copy
// for about a minute for everybody, so asking more often would only get the same copy back.
const REFRESH_MS = 60_000;

// Loads one library's day, and again every minute while the page is visible, when the phone
// comes back to the app, and when refresh() is called. Changing the library or the day shows
// the loading placeholder (the old day's rooms would be wrong); a refresh of the same day keeps
// what is on screen until the new copy arrives, and keeps it if that refresh fails.
export function useStudyRooms(
  library: StudyLibrary,
  date: string,
): { state: StudyRoomsState; refreshing: boolean; refresh: () => void } {
  const key = `${library}|${date}`;
  const [result, setResult] = useState<{
    key: string;
    state: StudyRoomsState;
  }>({ key, state: { status: "loading" } });
  const [version, setVersion] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(() => setVersion((current) => current + 1), []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setRefreshing(true);
      let next: StudyRoomsState;
      try {
        const res = await fetch(
          `/api/study-rooms?library=${library}&date=${date}`,
        );
        if (res.ok) {
          next = {
            status: "loaded",
            data: (await res.json()) as StudyRoomsResponse,
          };
        } else if (res.status === 502) {
          next = {
            status: "error",
            message: "The library's booking site isn't answering right now.",
          };
        } else {
          next = { status: "error", message: "Couldn't load the rooms." };
        }
      } catch {
        next = { status: "error", message: "Can't reach the server." };
      }
      if (cancelled) return;
      setRefreshing(false);
      setResult((current) =>
        // A failed refresh of a day already on screen keeps that day.
        next.status === "error" &&
        current.key === key &&
        current.state.status === "loaded"
          ? current
          : { key, state: next },
      );
    }

    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [library, date, key, version]);

  // The result belongs to the library and day it was loaded for; anything else is still loading.
  const state: StudyRoomsState =
    result.key === key ? result.state : { status: "loading" };
  return { state, refreshing, refresh };
}
