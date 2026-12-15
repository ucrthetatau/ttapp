import { useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/auth.ts";
import { useDialogClose } from "../components/useDialogClose.ts";
import { bannerSeen, markBannerSeen } from "./push.ts";
import { usePush } from "./pushContext.ts";

// The one-time nudge after sign-in, shown as a pop-up over the screen. Notifications only help
// if members turn them on, and a switch hidden in a menu will not be found, so this asks once,
// plainly, and says why. A pop-up is used so it cannot be scrolled past.
//
// It never fires the browser's permission prompt by itself. The Allow notifications button is the tap
// that does (iPhone only allows the prompt straight after a tap, and a "No" to a surprise
// prompt sticks until the member digs through settings).
//
// "Once" means once the member acts on it (Allow notifications, Not now, Got it, or closing it with
// Escape): then a flag is saved for them on this device and it never comes back. The menu
// switch stays for changing their mind. If turning on fails, the pop-up stays with the error
// so they can try again.
export default function PushBanner() {
  const auth = useAuth();
  const { state, error, toggle } = usePush();
  const email = auth.status === "signedIn" ? auth.me.email : null;
  // Which version of the pop-up is current. Officers raise it to bring the pop-up back.
  const version =
    auth.status === "signedIn" ? auth.me.notificationPromptVersion : 1;
  // The version this screen has dismissed it for, so raising the version shows it again
  // without a reload, and dismissing it hides it for this version only.
  const [dismissedFor, setDismissedFor] = useState<number | null>(null);
  const seen = dismissedFor === version;
  const dialog = useRef<HTMLDialogElement>(null);
  // Every way of closing (the buttons and Escape) plays the short exit first; the dialog's own
  // close event then runs finish() below.
  const requestClose = useDialogClose(dialog);

  // Notifications are on, however that happened (this pop-up, the menu switch, an earlier
  // visit): the member knows about the feature, so it is done for good. The effect only writes
  // the flag; the check below reads it, so it also holds if they switch off later.
  useEffect(() => {
    if (email && state === "on") markBannerSeen(email, version);
  }, [email, state, version]);

  // Only when there is something useful to say: it can be turned on right now, or (iPhone) the
  // app still has to be installed first. Already on, blocked and unsupported get nothing.
  const canTurnOn = state === "off" || state === "busy";
  const needsInstall = state === "needs-install";
  const visible =
    email !== null &&
    !seen &&
    !bannerSeen(email, version) &&
    (canTurnOn || needsInstall);

  // The browser's own <dialog> gives the dimmed backdrop and keeps focus inside it.
  useEffect(() => {
    const el = dialog.current;
    if (visible && el && !el.open) el.showModal();
  }, [visible]);

  if (!visible) return null;

  // Runs when the pop-up has closed, however it closed: the one chance is used up for good.
  function finish() {
    if (!email) return;
    markBannerSeen(email, version);
    setDismissedFor(version);
  }

  async function turnOn() {
    // A failure keeps the pop-up (with the error) instead of silently using up the one chance.
    if (await toggle()) requestClose();
  }

  return (
    <dialog
      ref={dialog}
      onClose={finish}
      // Escape: play the exit instead of the browser's instant close.
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      aria-labelledby="push-banner-title"
      className="fade-modal mx-auto mt-auto mb-0 w-full max-w-md rounded-t-3xl border-0 bg-transparent p-0 backdrop:bg-black/60"
    >
      <div className="rounded-t-3xl border border-b-0 border-hairline bg-surface px-6 pt-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center">
        <h2
          id="push-banner-title"
          className="text-2xl font-bold tracking-[-0.01em] text-ink"
        >
          {needsInstall ? "Turn on notifications" : "Allow notifications"}
        </h2>
        {needsInstall ? (
          <>
            <p className="mt-3 text-[17px] text-ink/90">
              You need them for votes, announcements and dues. On iPhone, tap
              Share, then Add to Home Screen, open the app from there, and turn
              them on in the menu.
            </p>
            <button
              type="button"
              onClick={requestClose}
              className="btn-main mt-6 min-h-11 w-full py-4"
            >
              Got it
            </button>
          </>
        ) : (
          <>
            <p className="mt-3 text-[17px] text-ink/90">
              You need them for votes, announcements and dues. Tap the button,
              then tap Allow when your phone asks.
            </p>
            {error && (
              <p role="alert" className="mt-3 text-sm text-bad">
                {error}
              </p>
            )}
            <div className="mt-6 flex flex-col gap-1">
              <button
                type="button"
                onClick={turnOn}
                disabled={state === "busy"}
                className="btn-main min-h-11 w-full py-4"
              >
                Allow notifications
              </button>
              <button
                type="button"
                onClick={requestClose}
                disabled={state === "busy"}
                className="min-h-11 rounded-full px-4 py-3 text-[15px] font-semibold text-ink/80 transition-colors duration-150 hover:bg-gold-tint/50 active:bg-gold-tint disabled:opacity-60"
              >
                Not now
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
