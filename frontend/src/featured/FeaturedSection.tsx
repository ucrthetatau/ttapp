import { FEATURED_MAX } from "@ttapp/shared";
import type { FeaturedItem, FeaturedResponse } from "@ttapp/shared";
import { useRef, useState } from "react";
import { useCard } from "../dashboard/useCard.ts";
import DetailsDialog from "../dashboard/DetailsDialog.tsx";
import {
  ChevronRightIcon,
  LinkIcon,
  PencilIcon,
  PlusIcon,
} from "../components/icons.tsx";
import { Skeleton } from "../components/Skeleton.tsx";
import FeaturedForm from "./FeaturedForm.tsx";
import ReorderForm from "./ReorderForm.tsx";
import ImageViewer from "./ImageViewer.tsx";
import { useFeaturedDoorbell } from "./useFeaturedDoorbell.ts";

// A carousel: one card fills the width and you swipe to the next. Every card is the same size:
// a picture area on top and the title and where it goes below. A link with no picture gets a
// plain tinted area with a link icon.
const CARD = "w-full shrink-0 snap-center";
// The track runs to both screen edges and is padded by this much on each side, so the card in
// view is centered with a sliver of its neighbors showing: a hint that there is more either way.
const PEEK = "px-[8%]";
const GAP_PX = 12; // the gap-3 between cards, needed to work out where each card starts

function CardBody({ item }: { item: FeaturedItem }) {
  return (
    <>
      {/* A picture with no title has no text below it, so its picture grows to fill the card and
          stay as tall as the others. */}
      <div
        className={`relative aspect-16/10 w-full overflow-hidden bg-gold-tint ${item.title ? "" : "flex-1"}`}
      >
        {item.imagePath ? (
          <img
            src={item.imagePath}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-gold-400">
            <span
              aria-hidden="true"
              className="grid h-14 w-14 place-items-center rounded-full bg-gold-400/15"
            >
              <LinkIcon className="h-7 w-7" />
            </span>
          </div>
        )}
      </div>
      {item.title && (
        <div className="px-4 pt-3 pb-4">
          <p className="line-clamp-2 text-[17px] leading-snug font-bold wrap-break-word text-ink">
            {item.title}
          </p>
          <p className="mt-0.5 truncate text-[15px] text-ink/70">
            {item.site ?? "Tap to enlarge"}
          </p>
        </div>
      )}
    </>
  );
}

// One card. A link opens its page in a new tab; a picture opens fullscreen. Whoever may change
// it also gets a small edit button in the corner (a sibling, since a button can't sit inside a link).
function Card({
  item,
  position,
  onOpenImage,
  onManage,
}: {
  item: FeaturedItem;
  position: string;
  onOpenImage: () => void;
  onManage: () => void;
}) {
  const face =
    "flex h-full w-full flex-col justify-start overflow-hidden rounded-3xl bg-surface text-left transition-[filter] duration-150 active:brightness-110";
  return (
    <li
      role="group"
      aria-roledescription="slide"
      aria-label={position}
      className={`relative ${CARD}`}
    >
      {item.url ? (
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className={face}
        >
          <CardBody item={item} />
        </a>
      ) : (
        <button
          type="button"
          onClick={onOpenImage}
          aria-label={item.title ? undefined : "Open picture"}
          className={face}
        >
          <CardBody item={item} />
        </button>
      )}
      {(item.canEdit || item.canDelete) && (
        <button
          type="button"
          onClick={onManage}
          aria-label={item.title ? `Edit ${item.title}` : "Edit picture"}
          className="glass absolute top-2 right-2 grid h-11 w-11 place-items-center rounded-full text-ink"
        >
          <PencilIcon className="h-5 w-5" />
        </button>
      )}
    </li>
  );
}

function CardsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading featured"
      className={`-mx-4 ${PEEK}`}
    >
      <div className="overflow-hidden rounded-3xl bg-surface">
        <Skeleton className="aspect-16/10 w-full rounded-none" />
        <div className="space-y-2.5 px-4 pt-3 pb-4">
          <Skeleton className="h-5 w-4/5" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      </div>
    </div>
  );
}

const reduceMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// The swipeable track with its dots and arrows. Which card is showing comes from how far the
// track has scrolled, so swiping, the dots and the arrows all agree.
function Carousel({
  items,
  onOpenImage,
  onManage,
}: {
  items: FeaturedItem[];
  onOpenImage: (item: FeaturedItem) => void;
  onManage: (item: FeaturedItem) => void;
}) {
  const track = useRef<HTMLUListElement>(null);
  const [scrolled, setScrolled] = useState(0);
  // The list can shrink (an item removed) while the track is scrolled past the new end.
  const active = Math.min(scrolled, items.length - 1);

  function step(): number {
    const first = track.current?.firstElementChild as HTMLElement | undefined;
    return (first?.offsetWidth ?? 1) + GAP_PX;
  }

  function goTo(index: number) {
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    track.current?.scrollTo({
      left: clamped * step(),
      behavior: reduceMotion() ? "auto" : "smooth",
    });
  }

  const arrow =
    "glass absolute top-1/3 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-ink [@media(hover:hover)]:grid";

  return (
    <div
      role="group"
      aria-roledescription="carousel"
      aria-label="Featured"
      className="-mx-4"
    >
      <div className="relative">
        <ul
          ref={track}
          onScroll={(event) =>
            setScrolled(Math.round(event.currentTarget.scrollLeft / step()))
          }
          className={`flex snap-x snap-mandatory gap-3 overflow-x-auto ${PEEK} [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
        >
          {items.map((item, index) => (
            <Card
              key={item.id}
              item={item}
              position={`${index + 1} of ${items.length}`}
              onOpenImage={() => onOpenImage(item)}
              onManage={() => onManage(item)}
            />
          ))}
        </ul>
        {items.length > 1 && active > 0 && (
          <button
            type="button"
            aria-label="Previous"
            onClick={() => goTo(active - 1)}
            className={`${arrow} left-2`}
          >
            <ChevronRightIcon className="h-5 w-5 rotate-180" />
          </button>
        )}
        {items.length > 1 && active < items.length - 1 && (
          <button
            type="button"
            aria-label="Next"
            onClick={() => goTo(active + 1)}
            className={`${arrow} right-2`}
          >
            <ChevronRightIcon className="h-5 w-5" />
          </button>
        )}
      </div>
      {items.length > 1 && (
        <div className="mt-1 flex justify-center">
          {items.map((item, index) => (
            // The visible dot is small; the button around it is the 44px tap target.
            <button
              key={item.id}
              type="button"
              aria-label={`Show ${index + 1} of ${items.length}`}
              aria-current={index === active}
              onClick={() => goTo(index)}
              className="grid h-11 w-6 place-items-center"
            >
              <span
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  index === active ? "w-5 bg-gold-400" : "w-1.5 bg-ink/30"
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type Dialog = { item: FeaturedItem | null } | "reorder" | null;

// "Featured": the first thing on Home. A carousel: one card at a time that you swipe through: links and pictures
// members want everyone to see right now. Anyone can add one (members once a week; the backend
// counts); the owner edits or removes theirs, and officers can remove any. It reloads by itself
// when the featured doorbell rings.
export default function FeaturedSection() {
  const { state, reload } = useCard<FeaturedResponse>("/api/featured");
  useFeaturedDoorbell(reload);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [viewing, setViewing] = useState<FeaturedItem | null>(null);

  const items = state.status === "loaded" ? state.data.items : [];

  return (
    <>
      <div className="mt-6 mb-3 flex min-h-11 items-center justify-between gap-3 px-1">
        <h2 className="text-2xl font-bold tracking-[-0.01em] text-ink">
          Featured
        </h2>
        {state.status === "loaded" && (
          <div className="flex items-center gap-2">
            {state.data.canReorder && items.length > 1 && (
              <button
                type="button"
                onClick={() => setDialog("reorder")}
                className="btn-small"
              >
                Reorder
              </button>
            )}
            <button
              type="button"
              onClick={() => setDialog({ item: null })}
              className="btn-small gap-1.5"
            >
              <PlusIcon className="h-4 w-4" />
              Add
            </button>
          </div>
        )}
      </div>

      {state.status === "loading" && <CardsSkeleton />}
      {state.status === "error" && (
        <p role="alert" className="px-1 text-sm text-bad">
          Featured: {state.message}
        </p>
      )}
      {state.status === "loaded" && items.length === 0 && (
        <p className="panel text-[17px] text-ink/70">
          Nothing featured right now. Add a link or picture everyone needs to
          see.
        </p>
      )}
      {items.length > 0 && (
        <Carousel
          items={items}
          onOpenImage={setViewing}
          onManage={(item) => setDialog({ item })}
        />
      )}

      <DetailsDialog
        open={dialog !== null}
        title="Featured"
        onClose={() => setDialog(null)}
      >
        {dialog === "reorder" && (
          <ReorderForm
            items={items}
            onDone={() => {
              setDialog(null);
              reload();
            }}
          />
        )}
        {dialog && dialog !== "reorder" && (
          <FeaturedForm
            // A new key per item, so one item's typing never carries over to another.
            key={dialog.item?.id ?? "new"}
            item={dialog.item}
            nextAddAt={state.status === "loaded" ? state.data.nextAddAt : null}
            full={items.length >= FEATURED_MAX}
            onDone={() => {
              setDialog(null);
              reload();
            }}
          />
        )}
      </DetailsDialog>
      <ImageViewer
        src={viewing?.imagePath ?? null}
        title={viewing?.title ?? ""}
        onClose={() => setViewing(null)}
      />
    </>
  );
}
