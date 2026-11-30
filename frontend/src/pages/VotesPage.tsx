import { VOTE_KIND_INFO } from "@ttapp/shared";
import type { PastVote, VoteSession } from "@ttapp/shared";
import { useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "../auth/auth.ts";
import { canRunVotes, canSeeVoteDetails } from "../votes/access.ts";
import { deleteVote } from "../votes/api.ts";
import CloseControls from "../votes/CloseControls.tsx";
import CurrentVoteCard from "../votes/CurrentVoteCard.tsx";
import DetailsDialog from "../dashboard/DetailsDialog.tsx";
import DetailsPanel from "../votes/DetailsPanel.tsx";
import ExplainInfo from "../votes/ExplainInfo.tsx";
import HeadcountControl from "../votes/HeadcountControl.tsx";
import OpenVoteDialog from "../votes/OpenVoteDialog.tsx";
import VoteModal from "../votes/VoteModal.tsx";
import { useVotes } from "../votes/useVotes.ts";
import { useVotesDoorbell } from "../votes/useVotesDoorbell.ts";
import SectionTitle from "../components/SectionTitle.tsx";
import { VoteCardSkeleton } from "../components/Skeleton.tsx";
import { ChevronRightIcon } from "../components/icons.tsx";

// One meeting's worth of finished votes: a muted header with the date and how many votes (tap it
// to fold the list away), and a card of rows under it while it is open. Whether it is open is
// kept by the page (see below).
function SessionGroup({
  session,
  open,
  onToggle,
  children,
}: {
  session: VoteSession;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const when = new Date(session.startedAt).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const count = session.votes.length;
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="-mx-1 flex w-[calc(100%+0.5rem)] items-center justify-between gap-3 rounded-2xl px-3 py-3 text-left text-[15px] font-semibold text-ink/70 transition-colors duration-150 hover:bg-gold-tint/50 active:bg-gold-tint"
      >
        <span>
          {when} · {count} {count === 1 ? "vote" : "votes"}
        </span>
        <ChevronRightIcon
          className={`h-5 w-5 shrink-0 text-ink/50 transition-transform duration-200 ease-(--ease-out-strong) motion-reduce:transition-none ${
            open ? "rotate-90" : ""
          }`}
        />
      </button>
      {open && (
        <ul className="panel mt-1 divide-y divide-ink/10 py-1.5">{children}</ul>
      )}
    </li>
  );
}

// One finished vote as a list row: how it ended (a round mark, and the words on the right, so it
// never depends on color alone), what it was and when it closed, and turnout. Never the yes/no
// split or who voted what (that is the Regent's private view, opened with the Details button).
// The info button explains the rule without the yes count. The buttons only show for people the
// backend would let use them; the backend refuses everyone else regardless.
function PastVoteRow({
  vote,
  onDetails,
  onDelete,
}: {
  vote: PastVote;
  onDetails?: () => void;
  onDelete?: () => void;
}) {
  const passed = vote.result === "pass";
  const time = new Date(vote.closedAt).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <li className="flex items-start gap-3.5 py-4">
      <span
        className={`mt-px flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
          passed
            ? "bg-ok-bright text-maroon-900"
            : "bg-bad-bright text-maroon-900"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {passed ? (
            <path d="M5 12.5 10 17.5 19 7" />
          ) : (
            <path d="M6 6l12 12M18 6 6 18" />
          )}
        </svg>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[18px] leading-snug font-bold text-ink">
          {vote.title}
        </p>
        <p className="mt-0.5 text-[15px] text-ink/70">
          {VOTE_KIND_INFO[vote.kind].label} · {time} · {vote.answered} of{" "}
          {vote.presentCount - vote.abstainCount}{" "}
          {vote.abstainCount > 0 ? "counted" : "present"} answered
          {vote.abstainCount > 0 && ` · ${vote.abstainCount} abstained`}
          {vote.tiebreak && " · tie decided by the Regent"}
        </p>
        {(onDetails || onDelete) && (
          <div className="mt-3 flex gap-2">
            {onDetails && (
              <button
                type="button"
                onClick={onDetails}
                className="btn-small min-h-11"
              >
                Details
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="min-h-11 rounded-full border border-ink/20 px-4 py-1.5 text-sm font-semibold text-bad hover:bg-gold-tint"
              >
                Delete
              </button>
            )}
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <span
          className={`pt-0.5 text-[15px] font-bold whitespace-nowrap ${
            passed ? "text-ok" : "text-bad"
          }`}
        >
          {passed ? "Passed" : "Did not pass"}
        </span>
        {/* The "i" sits in the corner of this little box, so its note opens under it. */}
        <span className="relative block h-7 w-7">
          <ExplainInfo
            kind={vote.kind}
            present={vote.presentCount}
            abstained={vote.abstainCount}
            corner="top-0 right-0"
          />
        </span>
      </div>
    </li>
  );
}

// /votes: the open vote (with Yes and No for members who may vote) and the recent results.
// The Regent (president) also gets the controls to run a meeting's votes: who is present, open,
// close, and the private details. Admins get the run controls but not the details, matching the
// backend's rules.
export default function VotesPage() {
  const auth = useAuth();
  const roles = auth.status === "signedIn" ? auth.me.roles : [];
  const isRegent = roles.includes("president");
  const runVotes = canRunVotes(roles);
  const seeDetails = canSeeVoteDetails(roles);

  const { state, reload, refreshCurrent } = useVotes();

  // When the Regent opens, closes or deletes a vote (or changes who is present), the backend
  // rings and this loads the new data by itself. The old screen stays until it arrives.
  useVotesDoorbell(reload, refreshCurrent);
  // How many sessions are listed. Each "Show more" press reveals the next older one.
  const [sessionsShown, setSessionsShown] = useState(1);
  // Which session drop-downs the person has opened or closed by hand, by key. Untouched ones
  // follow the default: only the newest is open.
  const [sessionOpen, setSessionOpen] = useState<Record<string, boolean>>({});
  const [dialogOpen, setDialogOpen] = useState(false);
  const [detailsFor, setDetailsFor] = useState<string | null>(null);
  const [closedResult, setClosedResult] = useState<"pass" | "fail" | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  // The open vote the member pressed "Decide later" on. A different vote pops up again.
  const [dismissedVote, setDismissedVote] = useState<string | null>(null);

  // After closing: the Regent goes straight to the private details; an admin, who may not see
  // those, just gets the result.
  function handleClosed(id: string, result: "pass" | "fail") {
    setError(null);
    if (seeDetails) {
      setDetailsFor(id);
      setClosedResult(null);
    } else {
      setClosedResult(result);
    }
    reload();
  }

  async function handleDeletePast(vote: PastVote) {
    const ok = window.confirm(
      `Delete "${vote.title}"? The vote and all its answers are removed, and a new vote can be opened. This can't be undone.`,
    );
    if (!ok) return;
    setError(null);
    const result = await deleteVote(vote.id);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    if (detailsFor === vote.id) setDetailsFor(null);
    reload();
  }

  const needsAnswer =
    state.status === "loaded" &&
    state.current !== null &&
    state.current.canAnswer &&
    state.current.myAnswer === "none" &&
    dismissedVote !== state.current.id;

  return (
    <main className="mx-auto max-w-2xl pt-3">
      {/* A big bold title level with the floating menu button, kept clear of it on the right. */}
      <header className="pr-14 pl-1">
        <h1 className="text-[44px] leading-none font-bold tracking-[-0.02em] text-ink">
          Votes
        </h1>
      </header>

      {error && (
        <p role="alert" className="mt-4 px-1 text-sm text-bad">
          {error}
        </p>
      )}

      {state.status === "loading" && (
        <div className="mt-8">
          <VoteCardSkeleton />
        </div>
      )}
      {state.status === "error" && (
        <p role="alert" className="mt-8 px-1 text-bad">
          {state.message}
        </p>
      )}
      {state.status === "loaded" && (
        <>
          {closedResult && (
            <p role="status" className="panel mt-4 py-4 font-medium text-ink">
              Vote closed: {closedResult === "pass" ? "passed" : "did not pass"}
              .
            </p>
          )}
          {/* The Regent's private view of a closed vote is a pop-up, so the result stands out. */}
          <DetailsDialog
            open={seeDetails && detailsFor !== null}
            title="Vote details"
            onClose={() => setDetailsFor(null)}
          >
            {detailsFor && (
              <DetailsPanel key={detailsFor} voteId={detailsFor} />
            )}
          </DetailsDialog>

          <SectionTitle>Open vote</SectionTitle>
          {state.current ? (
            <>
              {/* A vote you still have to answer pops up over the page. While it is up the
                  page behind shows no copy of it; answering or "Decide later" brings the
                  card back, with Yes and No still there. */}
              <VoteModal
                open={needsAnswer}
                onDismiss={() => setDismissedVote(state.current?.id ?? null)}
              >
                <CurrentVoteCard
                  vote={state.current}
                  isRegent={isRegent}
                  onChanged={reload}
                  controls={
                    runVotes ? (
                      <CloseControls
                        vote={state.current}
                        onClosed={handleClosed}
                        onDeleted={reload}
                        onChanged={reload}
                      />
                    ) : undefined
                  }
                />
              </VoteModal>
              {!needsAnswer && (
                <CurrentVoteCard
                  vote={state.current}
                  isRegent={isRegent}
                  onChanged={reload}
                  controls={
                    runVotes ? (
                      <CloseControls
                        vote={state.current}
                        onClosed={handleClosed}
                        onDeleted={reload}
                        onChanged={reload}
                      />
                    ) : undefined
                  }
                />
              )}
            </>
          ) : (
            <p className="panel text-ink/70">No open vote right now.</p>
          )}

          {runVotes && (
            <>
              <SectionTitle>Run the meeting</SectionTitle>
              <HeadcountControl
                headcount={state.headcount}
                onChanged={reload}
              />

              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => {
                    setClosedResult(null);
                    setDialogOpen(true);
                  }}
                  disabled={!state.headcount || state.current !== null}
                  className="btn-main w-full py-4 text-base"
                >
                  Open a vote
                </button>
                {!state.headcount && (
                  <p className="mt-2 px-1 text-sm text-ink/70">
                    Set who is present first.
                  </p>
                )}
                {state.headcount && state.current && (
                  <p className="mt-2 px-1 text-sm text-ink/70">
                    A vote is already open. Close it, or delete it to redo it.
                  </p>
                )}
              </div>

              {state.headcount && (
                <OpenVoteDialog
                  open={dialogOpen}
                  present={state.headcount.presentCount}
                  onClose={() => setDialogOpen(false)}
                  onOpened={() => {
                    setDialogOpen(false);
                    reload();
                  }}
                />
              )}
            </>
          )}

          <SectionTitle>Recent results</SectionTitle>
          {state.past.length === 0 ? (
            <p className="panel text-ink/70">No votes have been closed yet.</p>
          ) : (
            <ul className="space-y-1">
              {state.past.slice(0, sessionsShown).map((session, index) => {
                // Keyed by the session's first vote, which stays put when later votes join.
                const key = session.votes[0].id;
                return (
                  <SessionGroup
                    key={key}
                    session={session}
                    // Until someone taps it, only the newest session is open.
                    open={sessionOpen[key] ?? index === 0}
                    onToggle={() =>
                      setSessionOpen((prev) => ({
                        ...prev,
                        [key]: !(prev[key] ?? index === 0),
                      }))
                    }
                  >
                    {session.votes.map((vote) => (
                      <PastVoteRow
                        key={vote.id}
                        vote={vote}
                        onDetails={
                          seeDetails ? () => setDetailsFor(vote.id) : undefined
                        }
                        onDelete={
                          runVotes
                            ? () => void handleDeletePast(vote)
                            : undefined
                        }
                      />
                    ))}
                  </SessionGroup>
                );
              })}
            </ul>
          )}
          {state.past.length > sessionsShown && (
            <button
              type="button"
              onClick={() => setSessionsShown((n) => n + 1)}
              className="mx-auto mt-2 block px-4 py-3 text-[15px] font-semibold text-gold-400 hover:underline"
            >
              Show more
            </button>
          )}
        </>
      )}
    </main>
  );
}
