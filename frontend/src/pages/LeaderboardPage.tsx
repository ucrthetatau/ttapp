import type {
  BoardBadge,
  BoardResponse,
  MyInternships,
  WinStage,
} from "@ttapp/shared";
import { MAX_WEEKLY_GOAL } from "@ttapp/shared";
import { useEffect, useState } from "react";
import Avatar from "../components/Avatar.tsx";
import SectionTitle from "../components/SectionTitle.tsx";
import { Skeleton } from "../components/Skeleton.tsx";
import { useCard } from "../dashboard/useCard.ts";
import {
  answerWin,
  connectSheet,
  createSheet,
  disconnectSheet,
  refreshSheet,
  setFeedVisibility,
  setGoal,
} from "../internships/api.ts";
import type { Result } from "../internships/api.ts";
import { WIN_TEXT, appliedText } from "../internships/format.ts";
import { readSetup, saveSetup } from "../internships/setup.ts";
import WeekBar from "../internships/WeekBar.tsx";
import FeedRow from "../internships/FeedRow.tsx";
import { ICONS } from "../internships/icons.tsx";
import Wins from "../internships/Wins.tsx";
import { timeAgo } from "../posts/time.ts";

// /leaderboard: a slim summary of your own tracker, the chapter's recent wins, and the board.
// The board ranks by how many jobs each person applied to. The applications live in a Google
// Sheet each member keeps; opening this page re-reads it (the backend decides when that is due).

// A numbered step with a tick: done steps are gold, the next one is plain.
function Step({
  n,
  done,
  children,
}: {
  n: number;
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[14px] font-bold ${
          done ? "bg-gold-400 text-maroon-900" : "bg-ink/10 text-ink/70"
        }`}
      >
        {done ? "✓" : n}
      </span>
      <div className="min-w-0 flex-1 text-[15px] text-ink">{children}</div>
    </li>
  );
}

// Hidden for now: the "I already have a sheet" option under "Make my tracker".
const SHOW_OWN_SHEET = false;
// Hidden for now: the Wins feed above the board (and, with it, nothing else changes).
const SHOW_WINS = false;

// Setup. The main path is one tap: the app makes a sheet, shares it with you and connects it.
// "I already have a sheet" keeps the three manual steps: make a copy, share it with the app,
// paste the link. The first two are things the app cannot see happen, so the member ticks them
// (remembered on this phone); the third is done when the sheet connects.
function SetupSteps({
  me,
  onDone,
}: {
  me: MyInternships;
  onDone: (result: Result) => void;
}) {
  const canMake = me.canCreate && !me.connected;
  const [manual, setManual] = useState(!canMake);
  const [progress, setProgress] = useState(readSetup);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<"make" | "connect" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedAddress, setCopiedAddress] = useState(false);

  function update(next: typeof progress) {
    setProgress(next);
    saveSetup(next);
  }

  async function copyAddress() {
    if (!me.serviceAccountEmail) return;
    try {
      await navigator.clipboard.writeText(me.serviceAccountEmail);
      setCopiedAddress(true);
      window.setTimeout(() => setCopiedAddress(false), 2000);
    } catch {
      // Clipboard can be blocked; the address is selectable on screen.
    }
  }

  async function run(kind: "make" | "connect", action: () => Promise<Result>) {
    setBusy(kind);
    setError(null);
    const result = await action();
    setBusy(null);
    if (result.ok) {
      setLink("");
      update({ copied: true, shared: true });
      onDone(result);
    } else {
      setError(result.message);
    }
  }

  return (
    <div className="space-y-4">
      {canMake && (
        <>
          <button
            type="button"
            onClick={() => void run("make", createSheet)}
            disabled={busy !== null}
            className="btn-main min-h-11 w-full"
          >
            {busy === "make" ? "Making your sheet…" : "Make my tracker"}
          </button>
          <p className="text-[13px] text-ink/70">
            We make a Google Sheet, share it with you by email and connect it.
            The app only reads the dates; your company and role stay in the
            sheet, which only you and the app's account can open.
          </p>
          {/* "I already have a sheet" is hidden for now: set SHOW_OWN_SHEET to bring it back. */}
          {SHOW_OWN_SHEET && (
            <button
              type="button"
              aria-expanded={manual}
              onClick={() => setManual((open) => !open)}
              className="min-h-11 text-[15px] font-semibold text-gold-400 underline underline-offset-2"
            >
              I already have a sheet
            </button>
          )}
        </>
      )}

      {manual && (
        <>
          <ol className="space-y-4">
            <Step n={1} done={progress.copied}>
              <p className="font-bold">Make your copy of the template</p>
              {me.templateUrl ? (
                <a
                  href={me.templateUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => update({ ...progress, copied: true })}
                  className="font-semibold text-gold-400 underline underline-offset-2"
                >
                  Make a copy
                </a>
              ) : (
                <p className="text-ink/70">
                  Make a sheet with these column titles: {me.headers.join(", ")}
                  .
                </p>
              )}
            </Step>
            <Step n={2} done={progress.shared}>
              <p className="font-bold">Share it with the app as a Viewer</p>
              {me.serviceAccountEmail ? (
                <div className="mt-1.5 flex items-center gap-2">
                  <code className="min-w-0 flex-1 rounded-xl bg-black/25 px-3 py-2 text-[13px] break-all">
                    {me.serviceAccountEmail}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void copyAddress();
                      update({ ...progress, shared: true });
                    }}
                    className="btn-small shrink-0"
                  >
                    {copiedAddress ? "Copied" : "Copy"}
                  </button>
                </div>
              ) : (
                <p className="text-ink/70">
                  The app's address isn't set up on this server yet.
                </p>
              )}
            </Step>
            <Step n={3} done={false}>
              <p className="font-bold">Paste your sheet's link</p>
              <p className="text-ink/70">
                Open the tab, then copy the address bar.
              </p>
            </Step>
          </ol>
          <input
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/…"
            aria-label="Link to your sheet"
            className="field rounded-2xl border-transparent"
            inputMode="url"
          />
          <button
            type="button"
            onClick={() => void run("connect", () => connectSheet(link.trim()))}
            disabled={busy !== null || link.trim() === ""}
            className={`${canMake ? "btn-soft" : "btn-main"} min-h-11 w-full`}
          >
            {busy === "connect" ? "Checking your sheet…" : "Connect sheet"}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

// A new stage the sheet shows, with the choice to tell the chapter.
function WinPrompt({
  stage,
  busy,
  onAnswer,
}: {
  stage: WinStage;
  busy: boolean;
  onAnswer: (share: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-gold-tint px-4 py-3">
      <p className="min-w-0 flex-1 text-[15px] font-semibold text-ink">
        You {WIN_TEXT[stage]}. Share it with the chapter?
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => onAnswer(true)}
        className="btn-small bg-gold-400 text-maroon-900"
      >
        Share
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => onAnswer(false)}
        className="btn-small"
      >
        Not now
      </button>
    </div>
  );
}

// Your tracker: two lines that fit what you open the page for (how many, where you stand),
// with everything else under Details.
function YourTracker({
  me,
  apply,
}: {
  me: MyInternships;
  apply: (result: Result) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [details, setDetails] = useState(false);
  const [changing, setChanging] = useState(false);
  const [showSkipped, setShowSkipped] = useState(false);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalText, setGoalText] = useState("");

  async function run(label: string, action: () => Promise<Result>) {
    setBusy(label);
    setMessage(null);
    const result = await action();
    setBusy(null);
    if (result.ok) apply(result);
    else setMessage(result.message);
  }

  const goalValue = Number(goalText);
  const goalValid =
    Number.isInteger(goalValue) &&
    goalValue >= 1 &&
    goalValue <= MAX_WEEKLY_GOAL;

  async function saveGoal() {
    setBusy("goal");
    setMessage(null);
    const result = await setGoal(goalValue);
    setBusy(null);
    if (result.ok) {
      apply(result);
      setEditingGoal(false);
    } else {
      setMessage(result.message);
    }
  }

  return (
    <div className="space-y-4">
      {me.pendingWins.map((stage) => (
        <WinPrompt
          key={stage}
          stage={stage}
          busy={busy !== null}
          onAnswer={(share) => void run("win", () => answerWin(stage, share))}
        />
      ))}

      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold tracking-wide text-gold-400 uppercase">
            Weekly goal
          </p>
          <p className="mt-1 text-[34px] leading-none font-bold tracking-[-0.02em] text-ink tabular-nums">
            {me.weekApplications}/{me.goal}
            <span className="ml-1.5 text-[17px] font-semibold tracking-normal text-ink/70">
              applied this week
            </span>
          </p>
        </div>
        {!editingGoal && (
          <button
            type="button"
            onClick={() => {
              setGoalText(String(me.goal));
              setEditingGoal(true);
            }}
            className="btn-small shrink-0"
          >
            Edit goal
          </button>
        )}
      </div>

      <div>
        <WeekBar done={me.weekApplications} goal={me.goal} />
        {editingGoal && (
          <form
            className="mt-3 flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (goalValid) void saveGoal();
            }}
          >
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_WEEKLY_GOAL}
              value={goalText}
              onChange={(event) => setGoalText(event.target.value)}
              aria-label={`Applications per week (1 to ${MAX_WEEKLY_GOAL})`}
              className="field min-w-0 flex-1 rounded-2xl border-transparent"
              autoFocus
            />
            <button
              type="submit"
              disabled={busy !== null || !goalValid}
              className="btn-small bg-gold-400 text-maroon-900 disabled:opacity-50"
            >
              {busy === "goal" ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => setEditingGoal(false)}
              className="btn-small"
            >
              Cancel
            </button>
          </form>
        )}
      </div>

      {me.syncError && (
        <p role="alert" className="text-sm text-bad">
          Couldn't read your sheet: {me.syncError}. Showing the last numbers we
          had.
        </p>
      )}
      {me.skipped.length > 0 && (
        <div className="text-sm text-ink/70">
          <button
            type="button"
            onClick={() => setShowSkipped((open) => !open)}
            className="font-semibold text-gold-400 underline underline-offset-2"
          >
            {me.skipped.length}{" "}
            {me.skipped.length === 1 ? "row was" : "rows were"} left out
          </button>
          {showSkipped && (
            <ul className="mt-2 space-y-1">
              {me.skipped.map((row) => (
                <li key={row.row}>
                  Row {row.row}: {row.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {message && (
        <p role="alert" className="text-sm text-bad">
          {message}
        </p>
      )}

      <button
        type="button"
        aria-expanded={details}
        onClick={() => setDetails((open) => !open)}
        className="flex min-h-11 w-full items-center justify-between border-t border-ink/10 pt-3 text-[15px] font-semibold text-gold-400"
      >
        Details
        <span aria-hidden="true">{details ? "−" : "+"}</span>
      </button>

      {details && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void run("refresh", refreshSheet)}
              className="btn-small"
            >
              {busy === "refresh" ? "Reading…" : "Refresh"}
            </button>
            {me.sheetUrl && (
              <a
                href={me.sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-small"
              >
                Open my sheet
              </a>
            )}
            <button
              type="button"
              aria-pressed={me.showInFeed}
              disabled={busy !== null}
              onClick={() =>
                void run("feed", () => setFeedVisibility(!me.showInFeed))
              }
              className="btn-small"
            >
              {me.showInFeed ? "In the feed: on" : "In the feed: off"}
            </button>
            <button
              type="button"
              onClick={() => setChanging((open) => !open)}
              className="btn-small text-bad"
            >
              Delete sheet
            </button>
            {me.lastSyncedAt && (
              <span className="text-[13px] text-ink/60">
                Updated {timeAgo(me.lastSyncedAt)}
              </span>
            )}
          </div>

          {changing && (
            <div className="space-y-3 border-t border-ink/10 pt-4">
              <p className="text-[15px] text-ink/80">
                {me.ownedByApp
                  ? "This moves your sheet to the trash and removes your saved numbers and your place on the board. You can restore the sheet from your Drive's trash for 30 days."
                  : "This disconnects your sheet and removes your saved numbers and your place on the board. Your sheet stays in your Drive."}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void run("disconnect", disconnectSheet)}
                  className="btn-small bg-bad text-maroon-900 disabled:opacity-60"
                >
                  {busy === "disconnect" ? "Deleting…" : "Yes, delete it"}
                </button>
                <button
                  type="button"
                  onClick={() => setChanging(false)}
                  className="btn-small"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// A small round badge icon: the board shows the rarest two next to a name.
function BadgeDot({ badge }: { badge: BoardBadge }) {
  return (
    <span
      title={badge.label}
      aria-label={badge.label}
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gold-400 text-maroon-900"
    >
      <svg
        viewBox="0 0 24 24"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {ICONS[badge.key]}
      </svg>
    </span>
  );
}

function Board({ board }: { board: BoardResponse }) {
  const [period, setPeriod] = useState<"week" | "all">("week");
  // Tapping a row opens everything that person has earned.
  const [open, setOpen] = useState<string | null>(null);
  const count = (e: BoardResponse["entries"][number]) =>
    period === "all" ? e.applied : e.weekApplied;
  const sorted = [...board.entries].sort(
    (a, b) =>
      count(b) - count(a) ||
      b.applied - a.applied ||
      a.name.localeCompare(b.name),
  );
  // Ties share a rank within the board that is showing.
  const rankOf = (value: number) =>
    sorted.filter((e) => count(e) > value).length + 1;

  return (
    <>
      <div
        role="tablist"
        aria-label="Board"
        className="flex rounded-full bg-bar p-1"
      >
        {(["week", "all"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={period === value}
            onClick={() => setPeriod(value)}
            className={`min-h-11 flex-1 rounded-full text-[15px] font-semibold transition-colors ${
              period === value ? "bg-gold-400 text-maroon-900" : "text-ink/70"
            }`}
          >
            {value === "week" ? "Applied this week" : "Applied all time"}
          </button>
        ))}
      </div>

      {sorted.length === 0 ? (
        <p className="mt-4 px-1 text-[15px] text-ink/70">
          Nobody is on the board yet. Connect your sheet to be first.
        </p>
      ) : (
        <ol className="panel mt-4 space-y-1">
          {sorted.map((entry) => {
            const mine = entry.memberId === board.myId;
            const expanded = open === entry.memberId;
            const weeks = entry.ringWeeks;
            return (
              <li
                key={entry.memberId}
                className={`-mx-2 rounded-2xl px-3 ${mine ? "bg-gold-tint" : ""}`}
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : entry.memberId)}
                  className="flex min-h-14 w-full items-center gap-3 py-1 text-left"
                >
                  <span className="w-6 text-right text-[17px] font-bold text-ink/70 tabular-nums">
                    {rankOf(count(entry))}
                  </span>
                  <Avatar
                    name={entry.name}
                    picture={entry.pictureUrl}
                    size={40}
                    ring={entry.ring}
                  />
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="truncate text-lg font-bold text-ink">
                      {mine ? "You" : entry.name}
                    </span>
                    {entry.badges.slice(0, 2).map((badge) => (
                      <BadgeDot key={badge.key} badge={badge} />
                    ))}
                  </span>
                  <span className="text-lg font-bold whitespace-nowrap text-ink tabular-nums">
                    {appliedText(count(entry))}
                  </span>
                </button>
                {expanded && (
                  <div className="pb-3 pl-9 text-[15px] text-ink/80">
                    {entry.badges.length === 0 ? (
                      <p>No badges yet.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {entry.badges.map((badge) => (
                          <li
                            key={badge.key}
                            className="flex items-center gap-2"
                          >
                            <BadgeDot badge={badge} />
                            {badge.label}
                          </li>
                        ))}
                      </ul>
                    )}
                    {weeks.gold + weeks.silver + weeks.bronze > 0 && (
                      <p className="mt-2 text-ink/60">
                        Past weeks: {weeks.gold} gold · {weeks.silver} silver ·{" "}
                        {weeks.bronze} bronze
                      </p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}

export default function LeaderboardPage() {
  const mine = useCard<MyInternships>("/api/internships/me?fresh=1");
  const board = useCard<BoardResponse>("/api/internships/board");
  // A change you just made shows at once; the board is re-read to match.
  const [override, setOverride] = useState<MyInternships | null>(null);

  const loaded = mine.state.status === "loaded" ? mine.state.data : null;
  // A fresh load from the server replaces what a button press showed.
  useEffect(() => setOverride(null), [loaded]);
  const me = override ?? loaded;

  function apply(result: Result) {
    if (result.ok) {
      setOverride(result.me);
      board.reload();
    }
  }

  return (
    <main className="mx-auto max-w-2xl pt-3">
      <header className="pr-14 pl-1">
        <h1 className="text-[44px] leading-none font-bold tracking-[-0.02em] text-ink">
          Applications
        </h1>
      </header>

      <FeedRow />

      <SectionTitle>Your tracker</SectionTitle>
      <div className="panel">
        {mine.state.status === "loading" && me === null && (
          <div
            role="status"
            aria-label="Loading your tracker"
            className="space-y-3"
          >
            <Skeleton className="h-9 w-1/2" />
            <Skeleton className="h-3 w-full" />
          </div>
        )}
        {mine.state.status === "error" && me === null && (
          <p role="alert" className="text-sm text-bad">
            {mine.state.message}
          </p>
        )}
        {me && me.connected && <YourTracker me={me} apply={apply} />}
        {me && !me.connected && <SetupSteps me={me} onDone={apply} />}
      </div>

      {SHOW_WINS && board.state.status === "loaded" && (
        <Wins wins={board.state.data.wins} myId={board.state.data.myId} />
      )}

      <SectionTitle>Board</SectionTitle>
      {board.state.status === "loading" && (
        <div
          role="status"
          aria-label="Loading the board"
          className="panel space-y-3"
        >
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-10 w-full" />
          ))}
        </div>
      )}
      {board.state.status === "error" && (
        <p role="alert" className="px-1 text-sm text-bad">
          {board.state.message}
        </p>
      )}
      {board.state.status === "loaded" && <Board board={board.state.data} />}
    </main>
  );
}
