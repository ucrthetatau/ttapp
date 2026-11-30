import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useDialogClose } from "../components/useDialogClose.ts";

// The pop-up that puts an open vote in front of a member who still has to answer. Everything
// behind it fades out, so the vote is the one thing on the screen. It uses the browser's own
// <dialog>, which dims the page, traps focus and closes on Escape.
//
// "Decide later" closes it without answering; the vote stays on the page with its Yes and No
// buttons. The page decides when it is open: it opens by itself for a vote the member has not
// answered, and answering closes it.
export default function VoteModal({
  open,
  onDismiss,
  children,
}: {
  open: boolean;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // "Decide later" and Escape play the short exit before closing. Answering closes it at once,
  // because the page behind brings the card back in the same moment.
  const requestClose = useDialogClose(dialog);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={onDismiss}
      // Escape is the same as "Decide later".
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      aria-label="Vote now"
      className="fade-modal m-auto w-[calc(100%-2rem)] max-w-md overflow-visible bg-transparent p-0 backdrop:bg-page/85"
    >
      {open && (
        <>
          {children}
          <button
            type="button"
            onClick={requestClose}
            className="mt-3 min-h-11 w-full rounded-full px-4 py-3 text-[15px] font-semibold text-ink/80 transition-colors duration-150 hover:bg-gold-tint/50 active:bg-gold-tint"
          >
            Decide later
          </button>
        </>
      )}
    </dialog>
  );
}
