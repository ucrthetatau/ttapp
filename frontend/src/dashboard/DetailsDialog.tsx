import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useDialogClose } from "../components/useDialogClose.ts";

// A details pop-up in the same style as the notification pop-up: the browser's own <dialog>,
// which dims the page, keeps focus inside, and closes on Escape. Tapping the dimmed area
// outside the card closes it too.
export default function DetailsDialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);

  // Every way of closing (the close button, a tap on the dimmed area, Escape) plays the short
  // exit first.
  const requestClose = useDialogClose(dialog);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      // Start with focus on the card itself, not on the close button (which would show a
      // focus ring the moment the pop-up opens). Tab still reaches the buttons.
      card.current?.focus({ preventScroll: true });
    }
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      // Escape: play the exit instead of the browser's instant close.
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      // A click on the dialog element itself (not on the card inside it) is a click on the
      // dimmed backdrop.
      onClick={(event) => {
        if (event.target === dialog.current) requestClose();
      }}
      aria-label={title}
      className="fade-modal mx-auto mt-auto mb-0 w-full max-w-md rounded-t-3xl border-0 bg-transparent p-0 backdrop:bg-black/60"
    >
      {open && (
        <div
          ref={card}
          tabIndex={-1}
          className="relative rounded-t-3xl border border-b-0 border-hairline bg-surface px-6 pt-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] outline-none"
        >
          {/* The grab handle of a bottom sheet: it only says "this slides away". */}
          <span
            aria-hidden="true"
            className="absolute top-2.5 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-ink/20"
          />
          {/* No visible title: the number and its label right below already say what this is.
              The dialog's aria-label still names it for screen readers. The close button sits
              in the corner, so the content starts at the top instead of under its own row. */}
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close"
            className="absolute top-2 right-2 flex h-11 w-11 items-center justify-center rounded-full text-ink/50 transition-colors hover:bg-gold-tint hover:text-ink"
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          {children}
        </div>
      )}
    </dialog>
  );
}
