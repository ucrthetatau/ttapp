import { useRef } from "react";
import type { RefObject } from "react";

// Closes a <dialog> with a short exit (a fade and a small drop, 180ms, set in index.css) instead
// of vanishing. Hand the function it returns to every way of closing: the close button, a tap
// on the dimmed area and Escape (onCancel, after preventDefault). With "Reduce Motion" on it
// closes at once. The dialog's own close event still tells the parent, after the exit has played.
export function useDialogClose(
  dialog: RefObject<HTMLDialogElement | null>,
): () => void {
  const leaving = useRef(false);
  return () => {
    const el = dialog.current;
    if (!el || !el.open || leaving.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.close();
      return;
    }
    leaving.current = true;
    el.setAttribute("data-closing", "");
    setTimeout(() => {
      leaving.current = false;
      el.removeAttribute("data-closing");
      el.close();
    }, 180);
  };
}
