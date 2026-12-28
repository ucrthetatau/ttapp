import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { HttpError, getJson } from "../common/getJson.ts";

export type CardState<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; data: T };

/** One address's shared copy. Prefetching uses this too, so both mean the same copy. */
export function cardQuery<T>(url: string) {
  return queryOptions({
    queryKey: ["card", url],
    queryFn: () => getJson<T>(url),
  });
}

// Loads one dashboard card on its own: its own loading state and its own error, so a card
// that fails never blanks the others. The last copy (common/queryClient.ts) shows at once and
// stays on screen while a refresh runs. It also refreshes when the member returns to the app (a
// tab or an installed app coming back to the front), because the sheets and calendars have no
// doorbell of their own.
//
// `standIn` is another address whose copy may be shown until this one answers. A card that uses
// it keeps no copy of its own after it closes, so the two can never disagree.
export function useCard<T>(
  url: string,
  { standIn }: { standIn?: string } = {},
): {
  state: CardState<T>;
  /** True once `state` is this address's own answer, not a stand-in. */
  own: boolean;
  reload: () => void;
} {
  const client = useQueryClient();
  const { data, error, isPlaceholderData, refetch } = useQuery({
    ...cardQuery<T>(url),
    ...(standIn && {
      placeholderData: () =>
        client.getQueryData(cardQuery<T>(standIn).queryKey),
      gcTime: 0,
    }),
  });
  const reload = useCallback(() => void refetch(), [refetch]);

  // A blip (no signal, a server hiccup) keeps the last copy. A refusal ("not signed in", "not
  // allowed") does not: the old copy may be something this person should no longer see.
  const refused = error instanceof HttpError && error.status < 500;
  let state: CardState<T>;
  if (data !== undefined && !refused) state = { status: "loaded", data };
  else if (error) state = { status: "error", message: error.message };
  else state = { status: "loading" };

  return { state, own: data !== undefined && !isPlaceholderData, reload };
}
