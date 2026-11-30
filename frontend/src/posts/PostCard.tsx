import type { Post } from "@ttapp/shared";
import { useRef, useState } from "react";
import Avatar from "../components/Avatar.tsx";
import { deletePost, setRsvp } from "./api.ts";
import EditPostForm from "./EditPostForm.tsx";
import { linkify } from "./linkify.tsx";
import PostMenu from "./PostMenu.tsx";
import type { MenuAction } from "./PostMenu.tsx";
import SeenBy from "./SeenBy.tsx";
import { timeOfDay } from "./time.ts";
import { useReportSeen } from "./useSeen.ts";
import WhoList from "./WhoList.tsx";

// The post as it will look once the backend has accepted your answer. Taking back an answer
// (null) and changing it both come down to "remove my old answer, add the new one".
function withAnswer(post: Post, answer: boolean | null): Post {
  return {
    ...post,
    myAnswer: answer,
    yesCount:
      post.yesCount -
      (post.myAnswer === true ? 1 : 0) +
      (answer === true ? 1 : 0),
    noCount:
      post.noCount -
      (post.myAnswer === false ? 1 : 0) +
      (answer === false ? 1 : 0),
  };
}

// A pill with its count: gold for Yes, cream for No. The raised maroon until it is your answer,
// then filled, so your own answer stands out. Full-size touch target.
function AnswerButton({
  label,
  count,
  tone,
  selected,
  disabled,
  onClick,
}: {
  label: string;
  count: number;
  tone: "going" | "cant";
  selected: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const look = selected
    ? tone === "going"
      ? "bg-gold-400 text-maroon-900"
      : "bg-ink text-maroon-900"
    : "bg-gold-tint text-ink hover:brightness-110 active:brightness-125";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={`min-h-11 rounded-full px-5 py-2 text-[15px] font-bold transition duration-150 disabled:opacity-60 ${look}`}
    >
      {label} · {count}
    </button>
  );
}

// One post in the feed, as a card: the author and time on top, then the title and message, the
// RSVP buttons if it asks for one, and who has seen it. It sends its own RSVP and delete requests
// (the editor sends edits). When the backend accepts one, it tells the page what changed
// (onChanged / onDeleted) so only this post is updated. Whether Edit and Delete show at all is
// decided by the backend (canEdit, canDelete); the backend also refuses anything not allowed, so
// hiding a button is only a courtesy.
export default function PostCard({
  post,
  onChanged,
  onDeleted,
}: {
  post: Post;
  onChanged: (post: Post) => void;
  onDeleted: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showWho, setShowWho] = useState(false);
  const [editing, setEditing] = useState(false);
  // Watched so the backend learns this post was on screen (the author's own are ignored there).
  const article = useRef<HTMLElement>(null);
  useReportSeen(article, post.id);

  // Tapping the answer you already gave takes it back.
  async function handleAnswer(answer: boolean) {
    const next = post.myAnswer === answer ? null : answer;
    setBusy(true);
    setError(null);
    const result = await setRsvp(post.id, next);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onChanged(withAnswer(post, next));
  }

  async function handleDelete() {
    if (!window.confirm("Delete this announcement? This can't be undone here."))
      return;
    setBusy(true);
    setError(null);
    const result = await deletePost(post.id);
    if (!result.ok) {
      setBusy(false);
      setError(result.message);
      return;
    }
    onDeleted(post.id);
  }

  // What the three-dots menu offers. Edit is left out while you are already editing.
  const actions: MenuAction[] = [];
  if (post.canEdit && !editing) {
    actions.push({ label: "Edit", onSelect: () => setEditing(true) });
  }
  if (post.canDelete) {
    actions.push({
      label: "Delete",
      onSelect: () => void handleDelete(),
      danger: true,
    });
  }

  return (
    <article ref={article} className="panel flex items-start gap-3.5">
      <Avatar name={post.authorName} picture={post.authorPicture} size={44} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate">
            <span className="text-[17px] font-bold text-ink">
              {post.authorName}
            </span>{" "}
            <span
              className="text-[15px] text-ink/70"
              title={new Date(post.createdAt).toLocaleString()}
            >
              · {timeOfDay(post.createdAt)}
              {post.editedAt && (
                <span
                  title={`Edited ${new Date(post.editedAt).toLocaleString()}`}
                >
                  {" "}
                  (edited)
                </span>
              )}
            </span>
          </p>
          <PostMenu actions={actions} disabled={busy} />
        </div>

        <div className="mt-1.5">
          {editing ? (
            <EditPostForm
              post={post}
              onSaved={(saved) => {
                onChanged(saved);
                setEditing(false);
              }}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <>
              {post.title && (
                <p className="text-[19px] leading-snug font-bold wrap-break-word text-ink">
                  {post.title}
                </p>
              )}
              {post.body && (
                <p
                  className={`text-[17px] whitespace-pre-wrap wrap-break-word text-ink/90 ${post.title ? "mt-1" : ""}`}
                >
                  {linkify(post.body)}
                </p>
              )}
            </>
          )}

          {post.hasRsvp && (
            <div className="mt-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <AnswerButton
                  label="Yes"
                  tone="going"
                  count={post.yesCount}
                  selected={post.myAnswer === true}
                  disabled={busy}
                  onClick={() => void handleAnswer(true)}
                />
                <AnswerButton
                  label="No"
                  tone="cant"
                  count={post.noCount}
                  selected={post.myAnswer === false}
                  disabled={busy}
                  onClick={() => void handleAnswer(false)}
                />
                <button
                  type="button"
                  onClick={() => setShowWho((open) => !open)}
                  aria-expanded={showWho}
                  className="min-h-11 px-1 text-[15px] text-ink/70 underline-offset-2 hover:underline"
                >
                  {showWho ? "Hide who" : "Who?"}
                </button>
              </div>
              {post.myAnswer !== null && (
                <p className="mt-1 text-[13px] text-ink/70">
                  Tap again to undo.
                </p>
              )}
              {showWho && <WhoList post={post} />}
            </div>
          )}

          {error && (
            <p role="alert" className="mt-2 text-sm text-bad">
              {error}
            </p>
          )}
        </div>
        <div className="flex">
          <SeenBy post={post} />
        </div>
      </div>
    </article>
  );
}
