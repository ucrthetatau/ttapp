import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useDialogClose } from "../components/useDialogClose.ts";
import { createPost } from "./api.ts";
import { MAX_POST_LENGTH, MAX_TITLE_LENGTH } from "./limits.ts";

// Show the character count only when the limit is getting close, so the form stays quiet.
const COUNTER_FROM = Math.floor(MAX_POST_LENGTH * 0.8);

// The control at the top of the feed: a rounded "New post…" bar. Tapping it opens a pop-up
// asking for a title (required) and details (optional), with an "Ask for RSVP" toggle. The
// backend trims the texts and enforces the limits again; the counter and maxLength here only
// save people a round trip. onPosted refreshes the feed.
//
// What was typed is kept if the pop-up is closed without posting, so a tap outside by mistake
// does not lose it. It is cleared once the post goes through.
export default function ComposePost({ onPosted }: { onPosted: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [hasRsvp, setHasRsvp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleBox = useRef<HTMLInputElement>(null);
  // Every way of closing (the X, a tap on the dimmed area, Escape) plays the short exit first.
  const requestClose = useDialogClose(dialog);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      titleBox.current?.focus();
    }
    if (!open && el.open) el.close();
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await createPost(title, text, hasRsvp);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setTitle("");
    setText("");
    setHasRsvp(false);
    setOpen(false);
    onPosted();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block min-h-12 w-full rounded-full bg-surface px-5 py-3.5 text-left text-[17px] text-ink/70 transition-colors duration-150 hover:bg-gold-tint active:bg-gold-tint"
      >
        New announcement…
      </button>

      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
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
        aria-label="New announcement"
        className="fade-modal mx-auto mt-auto mb-0 max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto rounded-t-3xl border-0 bg-transparent p-0 backdrop:bg-black/60"
      >
        <form
          onSubmit={handleSubmit}
          className="relative rounded-t-3xl border border-b-0 border-hairline bg-surface px-5 pt-7 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
        >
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

          <p className="mb-4 pr-12 text-2xl font-bold tracking-[-0.01em] text-ink">
            New announcement
          </p>
          <input
            ref={titleBox}
            aria-label="Title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={MAX_TITLE_LENGTH}
            placeholder="Title"
            disabled={busy}
            className="field mb-3 rounded-2xl border-transparent font-bold disabled:opacity-60"
          />
          <textarea
            aria-label="Details"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={MAX_POST_LENGTH}
            rows={4}
            placeholder="Details (optional)"
            disabled={busy}
            className="field rounded-2xl border-transparent disabled:opacity-60"
          />
          {text.length >= COUNTER_FROM && (
            <p className="mt-1 text-right text-sm text-ink/60">
              {text.length} / {MAX_POST_LENGTH}
            </p>
          )}

          <div className="mt-4 flex items-center justify-between gap-3">
            <button
              type="button"
              aria-pressed={hasRsvp}
              onClick={() => setHasRsvp((on) => !on)}
              disabled={busy}
              className={`min-h-11 rounded-full px-5 py-2 text-sm font-semibold transition duration-150 disabled:opacity-60 ${
                hasRsvp
                  ? "bg-gold-400 text-maroon-900"
                  : "bg-gold-tint text-ink hover:brightness-110 active:brightness-125"
              }`}
            >
              Ask for RSVP
            </button>
            <button
              type="submit"
              disabled={busy || title.trim().length === 0}
              className="btn-main min-h-11 px-8"
            >
              {busy ? "Posting…" : "Post"}
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-sm text-bad">
              {error}
            </p>
          )}
        </form>
      </dialog>
    </>
  );
}
