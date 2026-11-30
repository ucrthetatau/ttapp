import { countedFor } from "@ttapp/shared";
import type { CurrentVote } from "@ttapp/shared";
import { useState } from "react";
import AbstainStepper from "./AbstainStepper.tsx";
import { closeVote, deleteVote, setAbstainers } from "./api.ts";
import Spinner from "../components/Spinner.tsx";

// Shown inside the open vote's card for the Regent (and admins). What they can do to the open vote: close it and count, or delete it and start over.
//
// The Regent also says how many of those present are abstaining (stepped out, asleep): a plain
// number that takes them out of the count for this vote only, so the headcount does not have to
// be changed by hand. It can change while the vote is open, for example when someone returns.
//
// The Regent can close at any time. Anyone counted who has not answered counts as no, and the
// confirm box says how many that is. The backend only refuses if more have answered than are
// counted, and its message shows here as it is. If a majority vote comes out
// exactly even, the backend answers "tie" and the Regent chooses yes or no, then closes again.
// The Regent decides the tie; they do not add a vote.
export default function CloseControls({
  vote,
  onClosed,
  onDeleted,
  onChanged,
}: {
  vote: CurrentVote;
  onClosed: (id: string, result: "pass" | "fail") => void;
  onDeleted: () => void;
  /** Called after the abstainer count changes, so the page loads the new numbers. */
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tie, setTie] = useState(false);
  const counted = countedFor(vote.presentCount, vote.abstainCount);

  async function changeAbstainers(next: number) {
    setBusy(true);
    setError(null);
    const result = await setAbstainers(next);
    setBusy(false);
    if (result.ok) onChanged();
    else setError(result.message);
  }

  async function close(tiebreak?: "yes" | "no") {
    setBusy(true);
    setError(null);
    const result = await closeVote(vote.id, tiebreak);
    setBusy(false);
    if (result.ok) {
      setTie(false);
      onClosed(vote.id, result.result);
    } else if (result.tie) {
      setTie(true);
    } else {
      setTie(false);
      setError(result.message);
    }
  }

  function handleClose() {
    const waiting = counted - vote.answered;
    const warning =
      waiting > 0
        ? ` ${waiting} of ${counted} ${vote.abstainCount > 0 ? "counted" : "present"} haven't answered and will count as no.`
        : "";
    if (
      window.confirm(
        `Close "${vote.title}" and count the votes?${warning} This can't be undone.`,
      )
    ) {
      void close();
    }
  }

  function handleTiebreak(choice: "yes" | "no") {
    const word = choice === "yes" ? "pass" : "fail";
    if (window.confirm(`Break the tie as ${choice}? The vote will ${word}.`)) {
      void close(choice);
    }
  }

  async function handleDelete() {
    const ok = window.confirm(
      `Delete "${vote.title}"? The vote and all its answers are removed, and a new vote can be opened. This can't be undone.`,
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    const result = await deleteVote(vote.id);
    setBusy(false);
    if (result.ok) onDeleted();
    else setError(result.message);
  }

  return (
    <div
      aria-label="Run this vote"
      className="mt-5 border-t border-ink/10 pt-5"
    >
      <AbstainStepper
        value={vote.abstainCount}
        max={Math.max(0, vote.presentCount - 1)}
        onChange={(next) => void changeAbstainers(next)}
        disabled={busy}
      />

      {vote.answered < counted && (
        <p className="mt-3 text-sm text-ink/70">
          {counted - vote.answered} haven't answered. They count as no if you
          close now.
        </p>
      )}

      {tie && (
        <div className="mt-3 rounded-xl bg-gold-tint px-3 py-3">
          <p className="text-sm font-medium text-ink">
            It's a tie. As Regent, you break it.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => handleTiebreak("yes")}
              disabled={busy}
              className="btn-soft flex-1 bg-surface px-3 py-2.5 text-sm"
            >
              Yes (it passes)
            </button>
            <button
              type="button"
              onClick={() => handleTiebreak("no")}
              disabled={busy}
              className="btn-soft flex-1 bg-surface px-3 py-2.5 text-sm"
            >
              No (it fails)
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {error}
        </p>
      )}

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={handleClose}
          disabled={busy}
          className="btn-main flex flex-1 items-center justify-center gap-2 py-3 text-sm"
        >
          {busy && <Spinner />}
          {busy ? "Closing…" : "Close vote"}
        </button>
        <button
          type="button"
          onClick={() => void handleDelete()}
          disabled={busy}
          className="rounded-full border border-ink/20 px-5 py-3 text-sm font-semibold text-bad transition-colors hover:bg-gold-tint disabled:opacity-60"
        >
          Delete
        </button>
      </div>
    </div>
  );
}
