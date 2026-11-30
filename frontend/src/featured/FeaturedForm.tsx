import { FEATURED_MAX } from "@ttapp/shared";
import type { FeaturedItem } from "@ttapp/shared";
import { useState } from "react";
import type { FormEvent } from "react";
import { ImageIcon } from "../components/icons.tsx";
import { addItem, editItem, removeItem } from "./api.ts";
import type { ItemChanges } from "./api.ts";
import { shrinkImage } from "./resizeImage.ts";

// The picture the form holds: nothing, a newly picked one (shrunk, as base64 text), or, when
// editing a link, "removed" (take its cover off).
type Picture =
  { kind: "none" } | { kind: "picked"; base64: string } | { kind: "removed" };

const input = "field rounded-2xl border-transparent disabled:opacity-60";

// When the weekly limit ends, said the way people say it: "Sunday, Dec 7".
function when(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

// The pop-up's content. With no item it adds one (a link or a picture); with an item it edits
// it, and its owner can also take it down. An officer who is not the owner only sees the
// remove button. The backend decides what is allowed; this only decides what to show.
export default function FeaturedForm({
  item,
  nextAddAt,
  full,
  onDone,
}: {
  item: FeaturedItem | null;
  nextAddAt: string | null;
  full: boolean;
  onDone: () => void;
}) {
  const editing = item !== null;
  const [kind, setKind] = useState<"link" | "image">(item?.kind ?? "link");
  const [title, setTitle] = useState(item?.title ?? "");
  const [url, setUrl] = useState(item?.url ?? "");
  const [picture, setPicture] = useState<Picture>({ kind: "none" });
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // What the picture box shows: the new one, else the item's current one (unless removed).
  const shown =
    picture.kind === "picked"
      ? `data:image/jpeg;base64,${picture.base64}`
      : picture.kind === "none"
        ? (item?.imagePath ?? null)
        : null;

  async function handlePick(file: File | undefined) {
    if (!file) return;
    setReading(true);
    setError(null);
    const base64 = await shrinkImage(file);
    setReading(false);
    if (base64) setPicture({ kind: "picked", base64 });
    else setError("Couldn’t use that picture. Try a JPEG or PNG.");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (kind === "image" && !shown) {
      setError("Choose a picture.");
      return;
    }

    setBusy(true);
    let message: string | null = null;
    if (!item) {
      const image = picture.kind === "picked" ? picture.base64 : undefined;
      const result =
        kind === "link"
          ? await addItem({ kind: "link", title, url, image })
          : await addItem({ kind: "image", title, image: image ?? "" });
      if (!result.ok) message = result.message;
    } else {
      const changes: ItemChanges = {};
      if (title.trim() !== item.title) changes.title = title;
      if (item.kind === "link" && url.trim() !== item.url) changes.url = url;
      if (picture.kind === "picked") changes.image = picture.base64;
      if (picture.kind === "removed") changes.image = null;
      if (Object.keys(changes).length > 0) {
        const result = await editItem(item.id, changes);
        if (!result.ok) message = result.message;
      }
    }
    setBusy(false);
    if (message) setError(message);
    else onDone();
  }

  async function handleRemove() {
    if (!item) return;
    if (
      !window.confirm(
        item.title
          ? `Take “${item.title}” off Featured?`
          : "Take this picture off Featured?",
      )
    )
      return;
    setBusy(true);
    setError(null);
    const result = await removeItem(item.id);
    setBusy(false);
    if (result.ok) onDone();
    else setError(result.message);
  }

  const heading = (
    <h2 className="mb-4 pr-10 text-sm text-ink/70">
      {editing ? "Featured" : "Add to Featured"}
    </h2>
  );

  // Officers can take anything down, but only the owner edits.
  if (item && !item.canEdit) {
    return (
      <>
        {heading}
        <p className="text-[19px] font-bold wrap-break-word text-ink">
          {item.title || "Picture"}
        </p>
        <button
          type="button"
          onClick={() => void handleRemove()}
          disabled={busy}
          className="btn-outline mt-5 w-full text-bad"
        >
          {busy ? "Removing…" : "Remove from Featured"}
        </button>
        {error && (
          <p role="alert" className="mt-3 text-sm text-bad">
            {error}
          </p>
        )}
      </>
    );
  }

  // Featured holds five items. Until one is removed there is nothing to add to.
  if (!editing && full) {
    return (
      <>
        {heading}
        <p className="text-[17px] text-ink">
          Featured is full. It holds {FEATURED_MAX} items, so once one is
          removed you can add yours.
        </p>
      </>
    );
  }

  // A member who already added one this week sees when they can add the next.
  if (!editing && nextAddAt) {
    return (
      <>
        {heading}
        <p className="text-[17px] text-ink">
          You can add one item a week. Your next one is available{" "}
          <span className="font-bold">{when(nextAddAt)}</span>.
        </p>
      </>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={editing ? "Edit featured item" : "Add to Featured"}
    >
      {heading}
      {!editing && (
        <div className="mb-4 grid grid-cols-2 gap-2">
          {(["link", "image"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={kind === option}
              onClick={() => setKind(option)}
              disabled={busy}
              className={`min-h-11 rounded-full px-4 text-[15px] font-semibold transition-colors ${
                kind === option
                  ? "bg-gold-400 text-maroon-900"
                  : "bg-gold-tint text-ink"
              }`}
            >
              {option === "link" ? "Link" : "Picture"}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-3">
        <input
          aria-label="Title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={
            kind === "link"
              ? "Title, for example Finals study rooms"
              : "Title (optional)"
          }
          required={kind === "link"}
          maxLength={80}
          disabled={busy}
          className={input}
        />
        {kind === "link" && (
          <input
            aria-label="Web address"
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://"
            required
            // The backend only accepts a lowercase "https://", and phones capitalize.
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="url"
            disabled={busy}
            className={input}
          />
        )}

        {shown && (
          <img
            src={shown}
            alt=""
            className="aspect-4/3 w-full rounded-2xl object-cover"
          />
        )}
        <div className="flex flex-wrap gap-2">
          <label
            className={`btn-soft inline-flex min-h-11 items-center gap-2 focus-within:ring-2 focus-within:ring-gold-400 ${
              busy || reading
                ? "pointer-events-none opacity-60"
                : "cursor-pointer"
            }`}
          >
            <ImageIcon className="h-5 w-5" />
            {reading
              ? "Preparing…"
              : shown
                ? "Change picture"
                : kind === "link"
                  ? "Add a cover (optional)"
                  : "Choose a picture"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={busy || reading}
              onChange={(event) => {
                void handlePick(event.target.files?.[0]);
                event.target.value = ""; // picking the same file again still counts
              }}
            />
          </label>
          {kind === "link" && shown && (
            <button
              type="button"
              onClick={() => setPicture({ kind: "removed" })}
              disabled={busy}
              className="min-h-11 rounded-full px-4 text-[15px] text-ink/70 underline-offset-2 hover:underline"
            >
              Remove cover
            </button>
          )}
        </div>
        {kind === "link" && !editing && !shown && (
          <p className="text-sm text-ink/70">
            Without a cover, we use the page’s own preview picture when it has
            one.
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={busy || reading}
        className="btn-main mt-5 min-h-11 w-full py-4"
      >
        {busy ? "Saving…" : editing ? "Save" : "Add to Featured"}
      </button>
      {item && (
        <button
          type="button"
          onClick={() => void handleRemove()}
          disabled={busy}
          className="mt-2 min-h-11 w-full rounded-full text-[15px] font-semibold text-bad transition-colors hover:bg-gold-tint disabled:opacity-60"
        >
          Remove from Featured
        </button>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {error}
        </p>
      )}
    </form>
  );
}
