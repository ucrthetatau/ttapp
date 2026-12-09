import type { BoardResponse, MyInternships } from "@ttapp/shared";
import { MAX_WEEKLY_GOAL, STAGE_POINTS } from "@ttapp/shared";
import { useEffect, useState } from "react";
import Avatar from "../components/Avatar.tsx";
import SectionTitle from "../components/SectionTitle.tsx";
import { Skeleton } from "../components/Skeleton.tsx";
import { useCard } from "../dashboard/useCard.ts";
import {
  announceOffer,
  connectSheet,
  disconnectSheet,
  refreshSheet,
  setGoal,
} from "../internships/api.ts";
import type { Result } from "../internships/api.ts";
import { pointsText, weeksText } from "../internships/format.ts";
import WeekBar from "../internships/WeekBar.tsx";
import { timeAgo } from "../posts/time.ts";

// /leaderboard: your internship tracker on top, then the chapter's board. The applications live
// in a Google Sheet the member keeps; opening this page re-reads it (the backend decides when
// that is due). The board shows names and points only.

// Three steps to connect a sheet. Shown to a brother who has none yet, and kept reachable
// afterwards through "Change sheet".
function SetupSteps({
  me,
  onDone,
}: {
  me: MyInternships;
  onDone: (result: Result) => void;
}) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setBusy(true);
    setError(null);
    const result = await connectSheet(link.trim());
    setBusy(false);
    if (result.ok) {
      setLink("");
      onDone(result);
    } else {
      setError(result.message);
    }
  }

  return (
    <div className="space-y-4">
      <ol className="space-y-3 text-[15px] text-ink">
        <li>
          <span className="font-bold">1. Get the template.</span>{" "}
          {me.templateUrl ? (
            <a
              href={me.templateUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-gold-400 underline underline-offset-2"
            >
              Make a copy
            </a>
          ) : (
            <span className="text-ink/70">
              Make a sheet with these column titles: {me.headers.join(", ")}.
            </span>
          )}
        </li>
        <li>
          <span className="font-bold">2. Share it</span> with{" "}
          {me.serviceAccountEmail ? (
            <code className="rounded bg-black/25 px-1.5 py-0.5 text-[13px] break-all">
              {me.serviceAccountEmail}
            </code>
          ) : (
            "the app's address (not set up on this server yet)"
          )}{" "}
          as a viewer.
        </li>
        <li>
          <span className="font-bold">3. Paste the link</span> from your
          browser's address bar, with the tab open.
        </li>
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
        onClick={() => void connect()}
        disabled={busy || link.trim() === ""}
        className="btn-main min-h-11 w-full"
      >
        {busy ? "Checking your sheet…" : "Connect sheet"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <p className="text-[13px] text-ink/70">
        Points: Applied {STAGE_POINTS.applied}, Online Assessment{" "}
        {STAGE_POINTS.assessment}, Interview {STAGE_POINTS.interview}, Offer{" "}
        {STAGE_POINTS.offer}. Only the dates are read. Your company and role
        stay in your sheet.
      </p>
    </div>
  );
}

function YourTracker({
  me,
  apply,
}: {
  me: MyInternships;
  apply: (result: Result) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [showSkipped, setShowSkipped] = useState(false);

  async function run(label: string, action: () => Promise<Result>) {
    setBusy(label);
    setMessage(null);
    const result = await action();
    setBusy(null);
    if (result.ok) apply(result);
    else setMessage(result.message);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <p className="text-[52px] leading-[0.9] font-bold tracking-[-0.03em] text-ink tabular-nums">
          {me.points}
          <span className="ml-1.5 text-[17px] font-semibold tracking-normal text-ink/70">
            points
          </span>
        </p>
        <p className="text-right text-[15px] font-medium text-ink/70">
          {me.rank !== null && (
            <span className="block text-lg font-bold text-ink">
              #{me.rank} of {me.members}
            </span>
          )}
          {me.weekPoints} this week
        </p>
      </div>

      <div>
        <WeekBar done={me.weekApplications} goal={me.goal} />
        <div className="mt-2 flex items-center justify-between gap-3 text-[15px] text-ink/70">
          <span>
            {me.weekApplications} of {me.goal} applications this week
            {me.streak > 0 && ` · ${weeksText(me.streak)} streak`}
          </span>
          <span className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Lower weekly goal"
              disabled={busy !== null || me.goal <= 1}
              onClick={() => void run("goal", () => setGoal(me.goal - 1))}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-gold-tint font-bold text-ink disabled:opacity-40"
            >
              −
            </button>
            <button
              type="button"
              aria-label="Raise weekly goal"
              disabled={busy !== null || me.goal >= MAX_WEEKLY_GOAL}
              onClick={() => void run("goal", () => setGoal(me.goal + 1))}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-gold-tint font-bold text-ink disabled:opacity-40"
            >
              +
            </button>
          </span>
        </div>
      </div>

      <ul className="flex flex-wrap gap-2" aria-label="Milestones">
        {me.milestones.map((m) => (
          <li
            key={m.key}
            className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${
              m.reached ? "bg-gold-400 text-maroon-900" : "bg-ink/10 text-ink/50"
            }`}
          >
            {m.label}
          </li>
        ))}
      </ul>

      {me.canAnnounceOffer && (
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void run("shout", announceOffer)}
          className="btn-main min-h-11 w-full"
        >
          {busy === "shout" ? "Telling the chapter…" : "Tell the chapter about your offer"}
        </button>
      )}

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
            {me.skipped.length} {me.skipped.length === 1 ? "row was" : "rows were"} left out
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
          <a href={me.sheetUrl} target="_blank" rel="noreferrer" className="btn-small">
            Open my sheet
          </a>
        )}
        <button
          type="button"
          onClick={() => setChanging((open) => !open)}
          className="btn-small"
        >
          Change sheet
        </button>
        {me.lastSyncedAt && (
          <span className="text-[13px] text-ink/60">
            Updated {timeAgo(me.lastSyncedAt)}
          </span>
        )}
      </div>

      {changing && (
        <div className="space-y-4 border-t border-ink/10 pt-4">
          <SetupSteps
            me={me}
            onDone={(result) => {
              setChanging(false);
              apply(result);
            }}
          />
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void run("disconnect", disconnectSheet)}
            className="min-h-11 w-full rounded-full text-[15px] font-semibold text-bad hover:bg-gold-tint disabled:opacity-60"
          >
            Disconnect and remove my saved dates
          </button>
        </div>
      )}
    </div>
  );
}

function Board({ board }: { board: BoardResponse }) {
  const [period, setPeriod] = useState<"week" | "all">("week");
  const sorted = [...board.entries].sort((a, b) =>
    period === "all"
      ? b.points - a.points || a.name.localeCompare(b.name)
      : b.weekPoints - a.weekPoints || b.points - a.points || a.name.localeCompare(b.name),
  );
  const shown = (e: (typeof sorted)[number]) =>
    period === "all" ? e.points : e.weekPoints;
  // Ties share a rank within the board that is showing.
  const rankOf = (value: number) =>
    sorted.filter((e) => shown(e) > value).length + 1;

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
            {value === "week" ? "This week" : "All time"}
          </button>
        ))}
      </div>

      {board.shouts.length > 0 && (
        <ul className="mt-4 space-y-2">
          {board.shouts.map((shout) => (
            <li
              key={`${shout.memberId}-${shout.at}`}
              className="rounded-2xl bg-gold-tint px-4 py-3 text-[15px] font-semibold text-ink"
            >
              {shout.name} got an internship offer · {timeAgo(shout.at)}
            </li>
          ))}
        </ul>
      )}

      {sorted.length === 0 ? (
        <p className="mt-4 px-1 text-[15px] text-ink/70">
          Nobody is on the board yet. Connect your sheet to be first.
        </p>
      ) : (
        <ol className="panel mt-4 space-y-1">
          {sorted.map((entry) => {
            const mine = entry.memberId === board.myId;
            return (
              <li
                key={entry.memberId}
                className={`-mx-2 flex items-center gap-3 rounded-2xl px-3 py-2 ${mine ? "bg-gold-tint" : ""}`}
              >
                <span className="w-6 text-right text-[17px] font-bold text-ink/70 tabular-nums">
                  {rankOf(shown(entry))}
                </span>
                <Avatar name={entry.name} picture={entry.pictureUrl} size={40} />
                <span className="min-w-0 flex-1 truncate text-lg font-bold text-ink">
                  {entry.name}
                  {mine && <span className="ml-2 text-[13px] text-ink/70">you</span>}
                </span>
                <span className="text-lg font-bold text-ink tabular-nums">
                  {pointsText(shown(entry))}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}

export default function LeaderboardPage() {
  const mine = useCard<MyInternships>("/api/internships/me");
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
          Leaderboard
        </h1>
      </header>

      <SectionTitle>Your tracker</SectionTitle>
      <div className="panel">
        {mine.state.status === "loading" && me === null && (
          <div role="status" aria-label="Loading your tracker" className="space-y-3">
            <Skeleton className="h-12 w-1/2" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-8 w-full" />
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

      <SectionTitle>Board</SectionTitle>
      {board.state.status === "loading" && (
        <div role="status" aria-label="Loading the board" className="panel space-y-3">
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
