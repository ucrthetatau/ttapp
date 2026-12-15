import { VOTE_KIND_INFO, canPass, countedFor } from "@ttapp/shared";
import type { CurrentVote } from "@ttapp/shared";
import { useState } from "react";
import type { ReactNode } from "react";
import { answerVote } from "./api.ts";
import ExplainInfo from "./ExplainInfo.tsx";
import { useSettled } from "../common/useSettled.ts";
import { MeterBar } from "../dashboard/MeterBar.tsx";
import Spinner from "../components/Spinner.tsx";
import { useFlash } from "../components/useFlash.ts";

// The open vote: what it is, what it needs, how many have answered, and (for members who may
// vote) the Yes and No buttons. Your own answer is highlighted and can be changed while the
// vote is open. Other people's answers are never shown, only how many have answered.
//
// The buttons are hidden when the backend says canAnswer is false, but that is only a courtesy:
// the backend refuses the answer itself, and its message shows here if one slips through.
export default function CurrentVoteCard({
  vote,
  isRegent,
  onChanged,
  controls,
}: {
  vote: CurrentVote;
  isRegent: boolean;
  onChanged: () => void;
  /** The Regent's close and delete buttons, shown at the bottom of this card. */
  controls?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  // Which button was tapped, so the spinner shows on that one while the answer is sent.
  const [sending, setSending] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  // What the vote is measured against: present minus the abstainers the Regent set.
  const counted = countedFor(vote.presentCount, vote.abstainCount);
  const passable = canPass(vote.kind, counted);
  const basis = vote.abstainCount > 0 ? "counted" : "present";
  // The "answered" number glows when someone else's answer comes in over the live update.
  const answeredChanged = useFlash(vote.answered);
  // The bar's fill, as a percentage of those counted. It fills once when the card first shows,
  // and then moves only when an answer comes in (coming back to the page doesn't replay it).
  const shown = useSettled(
    counted > 0 ? Math.min(100, (vote.answered / counted) * 100) : 0,
    `vote:${vote.id}`,
  );

  async function answer(value: boolean) {
    setBusy(true);
    setSending(value);
    setError(null);
    const result = await answerVote(value);
    setBusy(false);
    setSending(null);
    if (result.ok) onChanged();
    else setError(result.message);
  }

  // Big pills side by side like a ballot: Yes in gold, No as a cream outline. Once you have
  // answered, your answer gets a check mark and a ring, and the other one fades back. You can
  // still change it. Full-width surfaces show a press with a color change, not a scale.
  const button = (
    label: string,
    value: boolean,
    picked: boolean,
    other: boolean,
  ) => (
    <button
      type="button"
      onClick={() => void answer(value)}
      disabled={busy}
      aria-pressed={picked}
      className={`flex w-full items-center justify-center gap-2 rounded-full py-4 text-2xl font-bold transition duration-150 disabled:opacity-60 ${
        value
          ? "bg-gold-400 text-maroon-900 hover:bg-gold-300 active:bg-gold-300"
          : "border-2 border-ink/40 bg-transparent text-ink hover:bg-gold-tint active:bg-gold-tint"
      } ${picked ? "ring-2 ring-ink" : ""} ${other ? "opacity-60" : ""}`}
    >
      {sending === value && <Spinner />}
      {picked && sending !== value && (
        <svg
          className="pop"
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12.5 10 17.5 19 7" />
        </svg>
      )}
      {label}
    </button>
  );

  return (
    <section aria-label="Open vote" className="panel relative">
      <p className="pr-10 text-[15px] font-semibold text-gold-400">
        {VOTE_KIND_INFO[vote.kind].label}
      </p>
      <h2 className="mt-1 pr-8 text-[27px] leading-tight font-bold tracking-[-0.01em] text-ink">
        {vote.title}
      </h2>

      {/* The numbers, as on Home: how many have answered, big, and what the vote needs on the
          right. Then one dot per counted voter. */}
      <div className="mt-5 flex items-end justify-between gap-3">
        <p
          className={`rounded-lg text-[52px] leading-[0.9] font-bold tracking-[-0.03em] text-ink tabular-nums ${
            answeredChanged ? "flash" : ""
          }`}
        >
          {vote.answered}
          <span className="ml-2 text-lg font-medium tracking-normal text-ink/70">
            of {counted} answered
          </span>
        </p>
        <div className="text-right">
          <p className="text-[17px] leading-6 font-bold text-ink">
            {passable ? `Needs ${vote.yesNeeded} yes` : "Can’t pass"}
          </p>
          <p className="text-[15px] leading-5 font-medium text-ink/70">
            {passable
              ? `of ${counted} ${basis}`
              : `needs ${vote.yesNeeded}, only ${counted} ${basis}`}
          </p>
          {passable && vote.abstainCount > 0 && (
            <p className="text-[15px] leading-5 font-medium text-ink/70">
              {vote.abstainCount} abstaining
            </p>
          )}
        </div>
      </div>
      {counted > 0 && (
        <div
          role="progressbar"
          aria-label="Answered"
          aria-valuemin={0}
          aria-valuemax={counted}
          aria-valuenow={vote.answered}
          className="mt-4.5"
        >
          <MeterBar shown={shown} />
        </div>
      )}

      <ExplainInfo
        kind={vote.kind}
        present={vote.presentCount}
        abstained={vote.abstainCount}
      />

      {error && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {error}
        </p>
      )}

      {vote.canAnswer ? (
        <div className="mt-6 grid grid-cols-2 gap-3">
          {button("Yes", true, vote.myAnswer === "yes", vote.myAnswer === "no")}
          {button("No", false, vote.myAnswer === "no", vote.myAnswer === "yes")}
        </div>
      ) : (
        <p className="mt-6 rounded-2xl bg-gold-tint px-4 py-3 text-sm text-ink/80">
          {isRegent
            ? "The Regent counts the votes and does not vote."
            : "You can't answer this vote. Ask an officer if that looks wrong."}
        </p>
      )}
      {controls}
      {vote.canAnswer && vote.myAnswer !== "none" && (
        <p className="mt-4 text-center text-[14px] text-ink/70">
          You answered {vote.myAnswer}. You can change it until the vote closes.
        </p>
      )}
    </section>
  );
}
