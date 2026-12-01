import { ChevronRightIcon } from "../components/icons.tsx";
import Barcode from "./Barcode.tsx";
import { useGymPass } from "./useGymPass.ts";

// A small, working copy of the SRC pass for Home, for Potential New Members (whose Home has
// no floating gym button). Tapping anywhere on it opens the full pass screen, which is where
// the big barcode, the busy status and the sign-in form live. The barcode here is real and
// can be scanned, but it is short on purpose: the full screen is for the door.
//
// It keeps itself fresh (the barcode changes every 12 seconds) while it is on screen, and
// stops while the full screen is open so the two do not both poll.
export default function GymPassCard({
  screenOpen,
  onOpen,
}: {
  screenOpen: boolean;
  onOpen: () => void;
}) {
  const { state } = useGymPass(!screenOpen);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open SRC pass"
      className="panel mt-6 block w-full overflow-hidden p-0 text-left transition-transform duration-150 active:scale-[0.99]"
    >
      <span className="flex items-center justify-between gap-3 px-5 py-4">
        <span className="text-xl font-bold tracking-[-0.01em] text-ink">
          SRC Pass
        </span>
        <span className="flex min-w-0 items-center gap-2">
          {state.status === "ready" && (
            <span className="truncate text-[15px] text-ink/50">
              {state.username}
            </span>
          )}
          <ChevronRightIcon className="h-5 w-5 shrink-0 text-ink/50" />
        </span>
      </span>
      <span className="block px-3 pb-3">
        {state.status === "ready" ? (
          <Barcode value={state.barcode} height={64} />
        ) : state.status === "loading" ? (
          <span
            aria-hidden="true"
            className="skeleton block h-[88px] w-full rounded-2xl"
          />
        ) : (
          <span className="block rounded-2xl bg-gold-tint px-4 py-5 text-[15px] text-ink/80">
            {state.status === "not_connected"
              ? "Tap to connect your SRC sign-in"
              : state.status === "failed"
                ? "Couldn't sign you in. Tap to fix it"
                : "Can't reach the server. Tap to try again"}
          </span>
        )}
      </span>
    </button>
  );
}
