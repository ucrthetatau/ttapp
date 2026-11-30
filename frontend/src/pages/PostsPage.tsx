import { Fragment } from "react";
import { useCoalesced } from "../common/useCoalesced.ts";
import { useNow } from "../common/useNow.ts";
import ComposePost from "../posts/ComposePost.tsx";
import PostCard from "../posts/PostCard.tsx";
import { dayKey, dayLabel } from "../posts/time.ts";
import { useDoorbell } from "../posts/useDoorbell.ts";
import { usePosts } from "../posts/usePosts.ts";
import { PostSkeleton } from "../components/Skeleton.tsx";

// How far from the top still counts as "at the top": about a thumb's width. Past this the
// member is reading, and the page must not move on its own.
const AT_TOP_PX = 40;

// /posts: the chapter feed, newest first, with a "New post…" bar at the top that opens the
// compose pop-up. Everyone can read, post and RSVP. The backend decides which posts each
// person may delete (canDelete), so this page needs no role checks of its own.
export default function PostsPage() {
  const {
    state,
    reload,
    loadMore,
    checkForChanges,
    refreshCounts,
    replacePost,
    removePost,
  } = usePosts();
  const now = useNow();

  // The backend rings when something changes. An RSVP answer only moves numbers, so those
  // update quietly in place. A new, edited or deleted post changes what is on the page, so:
  // at the top of the feed it is shown at once (nothing can jump under your thumb there),
  // and anywhere further down a banner waits for you to tap. No event (a reconnect) means a
  // ring may have been missed, so it checks everything.
  // Someone seeing a post only moves the "seen by" row. Many people open the feed around the
  // same time after an announcement, so those rings are bunched: one refresh per few seconds.
  const refreshSeen = useCoalesced(() => void refreshCounts(), 3000);
  useDoorbell((event) => {
    if (event !== "rsvp-changed" && event !== "seen-changed") {
      void checkForChanges(window.scrollY < AT_TOP_PX);
    }
    if (event === "seen-changed") refreshSeen();
    else if (event === undefined || event === "rsvp-changed") {
      void refreshCounts();
    }
  });

  // The feed is never rearranged under your thumb while you read; you choose when to refresh.
  function showChanges() {
    reload();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <main className="mx-auto max-w-2xl pt-3">
      {/* A big bold title level with the floating menu button, kept clear of it on the right. */}
      <header className="pr-14 pl-1">
        <h1 className="text-[44px] leading-none font-bold tracking-[-0.02em] text-ink">
          Announcements
        </h1>
      </header>

      <div className="mt-6 mb-6">
        <ComposePost onPosted={reload} />
      </div>

      {state.status === "loaded" && state.pending && (
        <button
          type="button"
          onClick={showChanges}
          className="btn-main sticky top-2 z-10 mx-auto mb-3 block min-h-11 px-5 py-2.5 text-sm shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
        >
          {state.pending === "new"
            ? "New announcements · tap to show"
            : "Announcements changed · tap to refresh"}
        </button>
      )}

      {state.status === "loading" && (
        <div
          role="status"
          aria-label="Loading announcements"
          className="space-y-3"
        >
          <PostSkeleton />
          <PostSkeleton />
          <PostSkeleton />
        </div>
      )}
      {state.status === "error" && (
        <p role="alert" className="px-1 text-bad">
          {state.message}
        </p>
      )}
      {state.status === "loaded" && state.posts.length === 0 && (
        <p className="panel text-ink/70">No announcements yet.</p>
      )}
      {state.status === "loaded" && state.posts.length > 0 && (
        <>
          <ul className="space-y-3">
            {state.posts.map((post, index) => (
              <Fragment key={post.id}>
                {/* A bold title above the cards wherever the day changes, like the section
                    titles on Home, so posts from different days never run together. */}
                {(index === 0 ||
                  dayKey(post.createdAt) !==
                    dayKey(state.posts[index - 1].createdAt)) && (
                  <li
                    role="presentation"
                    className="px-1 pt-5 pb-0.5 text-[22px] font-bold tracking-[-0.01em] text-ink first:pt-0"
                  >
                    {dayLabel(post.createdAt, now)}
                  </li>
                )}
                <li>
                  <PostCard
                    post={post}
                    onChanged={replacePost}
                    onDeleted={removePost}
                  />
                </li>
              </Fragment>
            ))}
          </ul>
          {state.moreError && (
            <p role="alert" className="mt-3 px-1 text-sm text-bad">
              {state.moreError}
            </p>
          )}
          {state.hasMore && (
            <button
              type="button"
              onClick={() => void loadMore()}
              disabled={state.loadingMore}
              className="mt-4 min-h-11 w-full rounded-full bg-surface py-4 text-base font-semibold text-gold-400 transition-colors hover:bg-gold-tint active:bg-gold-tint disabled:opacity-60"
            >
              {state.loadingMore ? "Loading…" : "Load more"}
            </button>
          )}
        </>
      )}
    </main>
  );
}
