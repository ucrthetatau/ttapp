import type { Post, PostsResponse } from "@ttapp/shared";
import { Link } from "react-router";
import { useCoalesced } from "../common/useCoalesced.ts";
import { timeAgo } from "../posts/time.ts";
import { useDoorbell } from "../posts/useDoorbell.ts";
import Avatar from "../components/Avatar.tsx";
import SectionTitle from "../components/SectionTitle.tsx";
import { useCard } from "./useCard.ts";
import { Skeleton } from "../components/Skeleton.tsx";

const SHOWN = 2;

// One post: avatar, author, how long ago, and the first two lines. The whole row is a link to
// the feed, so there is no separate "see all" link to hunt for.
function PostRow({ post }: { post: Post }) {
  return (
    <Link
      to="/posts"
      className="-mx-2 flex items-start gap-3.5 rounded-2xl px-2 py-3.5 transition-colors duration-150 hover:bg-gold-tint/50 active:bg-gold-tint"
    >
      <Avatar name={post.authorName} picture={post.authorPicture} size={44} />
      <span className="block min-w-0 flex-1">
        <span className="block">
          <span className="text-[17px] font-bold text-ink">
            {post.authorName}
          </span>
          <span className="ml-1.5 text-[15px] text-ink/70">
            {timeAgo(post.createdAt)}
          </span>
        </span>
        {post.title ? (
          <>
            <span className="mt-0.5 line-clamp-1 text-[17px] font-semibold wrap-break-word text-ink">
              {post.title}
            </span>
            {post.body && (
              <span className="line-clamp-1 text-[17px] wrap-break-word text-ink/80">
                {post.body.split("\n")[0]}
              </span>
            )}
          </>
        ) : (
          <span className="mt-0.5 line-clamp-2 text-[17px] wrap-break-word whitespace-pre-line text-ink">
            {post.body}
          </span>
        )}
      </span>
    </Link>
  );
}

// "Announcements": the newest two, each cut short, under a title above the card. It reloads by
// itself when the feed doorbell rings. The feed page and this card never hear the doorbell at
// the same time, because only one of those pages is open.
export default function PostsCard() {
  const { state, reload } = useCard<PostsResponse>("/api/posts");
  const onRing = useCoalesced(reload, 1500);
  useDoorbell((event) => {
    // An RSVP answer or a view only moves numbers and photos, which this card does not show.
    if (event !== "rsvp-changed" && event !== "seen-changed") onRing();
  });

  return (
    <>
      <SectionTitle>Announcements</SectionTitle>
      <section className="panel py-2" aria-label="Latest announcements">
        {state.status === "loading" && (
          <div
            role="status"
            aria-label="Loading announcements"
            className="space-y-4 py-3"
          >
            {[0, 1].map((row) => (
              <div key={row} className="flex gap-3.5">
                <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2.5">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-4 w-4/5" />
                </div>
              </div>
            ))}
          </div>
        )}
        {state.status === "error" && (
          <p role="alert" className="py-3 text-sm text-bad">
            Announcements: {state.message}
          </p>
        )}
        {state.status === "loaded" && state.data.posts.length === 0 && (
          <p className="py-3 text-sm text-ink/70">No announcements yet.</p>
        )}
        {state.status === "loaded" && state.data.posts.length > 0 && (
          <div className="divide-y divide-ink/10">
            {state.data.posts.slice(0, SHOWN).map((post) => (
              <PostRow key={post.id} post={post} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
