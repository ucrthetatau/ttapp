import type { MyInternships } from "@ttapp/shared";
import { useEffect, useRef } from "react";
import { useCard } from "../dashboard/useCard.ts";
import { useDialogClose } from "../components/useDialogClose.ts";
import { MY_TRACKER } from "./useMyTracker.ts";

// A one-time pop-up for brothers who have a tracker sheet (made one, or had one made for them):
// it was emailed to them. Shown once per person on each phone (remembered in localStorage by
// email). Someone with no sheet yet sees nothing, and gets it later if one is connected.
const KEY_PREFIX = "trackerNoticeSeen:";

export function trackerNoticeSeen(email: string): boolean {
  try {
    return localStorage.getItem(KEY_PREFIX + email) === "1";
  } catch {
    // Storage blocked: stay quiet rather than show it on every visit.
    return true;
  }
}

function markSeen(email: string) {
  try {
    localStorage.setItem(KEY_PREFIX + email, "1");
  } catch {
    // Nothing to do; see trackerNoticeSeen.
  }
}

export default function TrackerNotice({ email }: { email: string }) {
  const { state } = useCard<MyInternships>(MY_TRACKER);
  if (state.status !== "loaded" || !state.data.connected) return null;
  return <NoticeDialog email={email} />;
}

function NoticeDialog({ email }: { email: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const requestClose = useDialogClose(dialog);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      onClose={() => markSeen(email)}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === dialog.current) requestClose();
      }}
      aria-labelledby="tracker-notice-title"
      className="fade-modal mx-auto mt-auto mb-0 w-full max-w-md rounded-t-3xl border-0 bg-transparent p-0 backdrop:bg-black/60"
    >
      <div className="space-y-4 rounded-t-3xl border border-b-0 border-hairline bg-surface px-5 pt-7 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <h2
          id="tracker-notice-title"
          className="text-2xl font-bold tracking-[-0.01em] text-ink"
        >
          Your tracker is in your email
        </h2>
        <p className="text-[15px] text-ink/80">
          We emailed you a Google Sheet to log your applications. Open it from
          your inbox, then see your count on the Applications tab.
        </p>
        <button
          type="button"
          autoFocus
          onClick={requestClose}
          className="btn-main min-h-11 w-full"
        >
          Got it
        </button>
      </div>
    </dialog>
  );
}
