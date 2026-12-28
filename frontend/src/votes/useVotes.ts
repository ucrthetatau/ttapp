import type {
  CurrentVote,
  CurrentVoteResponse,
  HeadcountResponse,
  VoteSession,
  PastVotesResponse,
} from "@ttapp/shared";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { HttpError, getJson } from "../common/getJson.ts";

// How often a Votes page that is on screen checks whether the open vote changed, in case the
// live doorbell does not reach it (some Wi-Fi networks block the kind of connection it uses).
// One small request per phone: fifty phones are about five requests a second.
const POLL_MS = 10_000;
// Every this many checks, reload the whole screen instead of just the open vote, so a missed
// ring about a closed vote or the headcount is caught too (about once a minute).
const FULL_RELOAD_EVERY = 6;

type Votes = {
  current: CurrentVote | null;
  past: VoteSession[];
  headcount: HeadcountResponse;
};

export type VotesState =
  | { status: "loading" }
  | { status: "error"; message: string }
  // Results from last time are ready, but whether a vote is open is not known yet.
  | { status: "checking"; past: VoteSession[] }
  | ({ status: "loaded" } & Votes);

/** The closed votes. The only part of this screen that is remembered or fetched ahead. */
export const pastVotesQuery = queryOptions({
  queryKey: ["votes", "past"],
  queryFn: async () =>
    (await getJson<PastVotesResponse>("/api/votes")).sessions,
});

// Everything on the screen. gcTime 0: it is forgotten the moment the screen closes, so an open
// vote is never shown from memory. An old copy could offer Yes and No for a vote that is over.
const votesQuery = queryOptions({
  queryKey: ["votes", "screen"],
  queryFn: async (): Promise<Votes> => {
    const [current, past, headcount] = await Promise.all([
      getJson<CurrentVoteResponse>("/api/votes/current"),
      getJson<PastVotesResponse>("/api/votes"),
      getJson<HeadcountResponse>("/api/votes/headcount"),
    ]);
    return { current, past: past.sessions, headcount };
  },
  gcTime: 0,
  // The checks below and the doorbell keep it up to date.
  refetchOnWindowFocus: false,
});

// Loads the open vote, the recent results and the headcount together when the screen opens,
// and again when reload() is called (after answering, or after the Regent does something).
// The old screen stays until the new data arrives. On opening, the results from last time show
// while the open vote is being checked.
export function useVotes(): {
  state: VotesState;
  reload: () => void;
  refreshCurrent: () => Promise<void>;
} {
  const client = useQueryClient();
  const { data, error, refetch } = useQuery(votesQuery);
  const { data: remembered } = useQuery({ ...pastVotesQuery, enabled: false });
  const reload = useCallback(() => void refetch(), [refetch]);

  // Remember the newest results for the next visit.
  const past = data?.past;
  useEffect(() => {
    if (past) client.setQueryData(pastVotesQuery.queryKey, past);
  }, [client, past]);

  // Looks at just the open vote (one small request) and brings the screen up to date.
  //   - Same vote, different numbers (someone answered, or you did): only the open vote card
  //     is updated in place, nothing else is fetched.
  //   - A different vote, or none now (one opened, closed or was deleted): everything may have
  //     changed (the results list, the headcount), so the whole screen reloads.
  // Answers are by far the most frequent change, and every phone gets told about each one, so
  // keeping that case to a single request is what keeps the server fast while people vote.
  const refreshCurrent = useCallback(async () => {
    const { queryKey } = votesQuery;
    if (!client.getQueryData(queryKey)) {
      // Nothing loaded yet: try the whole screen, or leave a load that is still running alone.
      await refetch({ cancelRefetch: false });
      return;
    }
    try {
      const current = await getJson<CurrentVoteResponse>("/api/votes/current");
      const before = client.getQueryData(queryKey);
      if (!before) return; // the screen closed meanwhile
      if ((before.current?.id ?? null) !== (current?.id ?? null)) {
        reload();
        return;
      }
      client.setQueryData(queryKey, { ...before, current });
    } catch {
      // A blip is fine: the next check tries again.
    }
  }, [client, refetch, reload]);

  // A safety net behind the doorbell: while the page is on screen, check the open vote every
  // few seconds, and reload everything about once a minute. If the doorbell works this finds
  // nothing new. The full reload is three requests, so it is kept rare.
  useEffect(() => {
    let ticks = 0;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      ticks += 1;
      if (ticks % FULL_RELOAD_EVERY === 0) reload();
      else void refreshCurrent();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refreshCurrent, reload]);

  let state: VotesState;
  if (error) {
    state = {
      status: "error",
      message:
        error instanceof HttpError ? "Couldn't load the votes." : error.message,
    };
  } else if (data) state = { status: "loaded", ...data };
  else if (remembered) state = { status: "checking", past: remembered };
  else state = { status: "loading" };

  return { state, reload, refreshCurrent };
}
