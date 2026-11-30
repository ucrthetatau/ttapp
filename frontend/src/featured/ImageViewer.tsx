import { useEffect, useRef } from "react";
import { CloseIcon } from "../components/icons.tsx";
import { useDialogClose } from "../components/useDialogClose.ts";

// A picture shown as large as the screen allows, on a dark backdrop. A tap anywhere (or the
// close button, or Escape) closes it, with the same short exit as the other pop-ups. Its own
// <dialog>, so the page behind is dimmed and focus stays inside.
export default function ImageViewer({
  src,
  title,
  onClose,
}: {
  src: string | null;
  title: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const requestClose = useDialogClose(dialog);
  const open = src !== null;

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      aria-label={title || "Picture"}
      className="fade-modal m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-transparent p-0 backdrop:bg-black/90"
    >
      {open && (
        <div
          onClick={requestClose}
          className="flex h-full w-full flex-col items-center justify-center gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close"
            className="glass absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 flex h-11 w-11 items-center justify-center rounded-full text-ink"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
          <img
            src={src}
            alt={title || "Featured picture"}
            className="min-h-0 max-w-full flex-1 rounded-2xl object-contain"
          />
          {title && (
            <p className="max-w-full px-2 text-center text-[17px] font-semibold text-ink">
              {title}
            </p>
          )}
        </div>
      )}
    </dialog>
  );
}
