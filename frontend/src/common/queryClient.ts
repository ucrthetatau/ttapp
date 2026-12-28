import { QueryClient } from "@tanstack/react-query";

// The app's shared memory of what the server last said. Screens used to forget their data when
// you left them, so every tab tap started from grey placeholders. Now a screen shows the last
// copy at once and refreshes it behind the scenes.
//
// It lives in memory only (never on disk), and AuthProvider empties it on sign-out.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Opening a screen always asks the server again; the copy only fills the wait.
      refetchOnMount: "always",
      // Coming back to the app refreshes what is on screen, but flipping between apps every few
      // seconds should not cause a request each time.
      staleTime: 30_000,
      // A copy nobody has looked at for this long is dropped, not shown.
      gcTime: 30 * 60_000,
      // A failure shows straight away instead of after several silent tries.
      retry: false,
      // Try even when the phone claims to be offline, so the screen can say what is wrong.
      networkMode: "always",
    },
  },
});
