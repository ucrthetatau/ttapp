import type { HeadcountResponse } from "@ttapp/shared";
import { useState } from "react";
import Spinner from "../components/Spinner.tsx";
import type { FormEvent } from "react";
import { setHeadcount } from "./api.ts";

// "Who is present": the Regent says how many members are in the room, once for the meeting.
// Every vote is measured against this number (bylaws: percentages are of those present), so a
// vote cannot be opened without it. It can be changed at any time, for example when someone
// leaves in the middle of deliberation, and an open vote follows the new number.
//
// It expires by itself after 90 minutes with no activity, so a number left over from an earlier
// meeting never counts. There is no quorum warning: the Scribe makes the official check.
//
// The card is kept bare on purpose: the current number, big, with its short label, and one pill
// that holds the box and its button. There is no description line to read.
export default function HeadcountControl({
  headcount,
  onChanged,
}: {
  headcount: HeadcountResponse;
  onChanged: () => void;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1) {
      setError("Enter how many members are present, as a whole number.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await setHeadcount(number);
    setBusy(false);
    if (result.ok) {
      setValue("");
      onChanged();
    } else {
      setError(result.message);
    }
  }

  return (
    <section aria-label="Voters present" className="panel">
      <div className="flex items-end justify-between gap-3">
        <p className="text-[52px] leading-[0.9] font-bold tracking-[-0.03em] text-ink tabular-nums">
          {headcount ? headcount.presentCount : "–"}
        </p>
        <h2 className="pb-1 text-[17px] font-semibold text-ink">
          Voters present
        </h2>
      </div>

      <form
        onSubmit={submit}
        className="mt-5 flex items-center rounded-full bg-black/25 p-1.5 focus-within:ring-2 focus-within:ring-gold-400"
      >
        <label htmlFor="present-count" className="sr-only">
          Number of members present
        </label>
        <input
          id="present-count"
          type="number"
          min={1}
          inputMode="numeric"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Number here"
          className="min-w-0 flex-1 bg-transparent px-3 text-center text-lg font-bold text-ink placeholder:text-ink/40 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || value === ""}
          className="btn-main flex items-center justify-center gap-2 px-6 py-3"
        >
          {busy && <Spinner />}
          {busy ? "Saving…" : headcount ? "Update" : "Set"}
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm text-bad">
          {error}
        </p>
      )}
    </section>
  );
}
