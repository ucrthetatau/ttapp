import type { FeaturedItem } from "@ttapp/shared";
import { useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { LinkIcon } from "../components/icons.tsx";
import { reorderItems } from "./api.ts";

const ROW = 68; // each row is 64px tall with a 4px gap; fixed, so a drag can work out the slot

function move<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  const [taken] = next.splice(from, 1);
  next.splice(to, 0, taken!);
  return next;
}

type Drag = { id: string; from: number; dy: number };

// The pop-up's content for officers and admins: the items in a list, each with a handle to
// drag it to a new place (arrow keys on the handle do the same). Nothing is saved until Save.
export default function ReorderForm({
  items,
  onDone,
}: {
  items: FeaturedItem[];
  onDone: () => void;
}) {
  const [order, setOrder] = useState(items);
  const [drag, setDrag] = useState<Drag | null>(null);
  const startY = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const slot = drag
    ? Math.max(
        0,
        Math.min(
          order.length - 1,
          Math.round((drag.from * ROW + drag.dy) / ROW),
        ),
      )
    : 0;

  function onDown(event: PointerEvent<HTMLButtonElement>, index: number) {
    event.currentTarget.setPointerCapture(event.pointerId);
    startY.current = event.clientY;
    setDrag({ id: order[index]!.id, from: index, dy: 0 });
  }
  function onMove(event: PointerEvent<HTMLButtonElement>) {
    if (!drag) return;
    setDrag({ ...drag, dy: event.clientY - startY.current });
  }
  function onUp() {
    if (!drag) return;
    if (slot !== drag.from) setOrder(move(order, drag.from, slot));
    setDrag(null);
  }
  function onKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const to =
      event.key === "ArrowUp"
        ? index - 1
        : event.key === "ArrowDown"
          ? index + 1
          : index;
    if (to === index || to < 0 || to >= order.length) return;
    event.preventDefault();
    setOrder(move(order, index, to));
    // The list re-renders in the new order; keep focus on the same item's handle.
    const id = order[index]!.id;
    requestAnimationFrame(() =>
      document.getElementById(`featured-handle-${id}`)?.focus(),
    );
  }

  // Where each row sits right now: the dragged one follows the finger; the others make room.
  function top(item: FeaturedItem, index: number): number {
    if (!drag) return index * ROW;
    if (item.id === drag.id) return drag.from * ROW + drag.dy;
    let shown = index;
    if (index > drag.from && index <= slot) shown = index - 1;
    if (index < drag.from && index >= slot) shown = index + 1;
    return shown * ROW;
  }

  async function save() {
    setBusy(true);
    setError(null);
    const result = await reorderItems(order.map((item) => item.id));
    setBusy(false);
    if (result.ok) onDone();
    else setError(result.message);
  }

  return (
    <div>
      <p className="mb-3 text-[15px] text-ink/70">
        Drag the handle to move an item. The first one shows first on Home.
      </p>
      <ul className="relative" style={{ height: order.length * ROW - 4 }}>
        {order.map((item, index) => {
          const dragging = drag?.id === item.id;
          return (
            <li
              key={item.id}
              className={`absolute inset-x-0 flex h-16 items-center gap-3 rounded-2xl bg-surface pr-2 pl-2 ${
                dragging
                  ? "z-10 shadow-lg"
                  : "transition-[top] duration-150 motion-reduce:transition-none"
              }`}
              style={{ top: top(item, index) }}
            >
              <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-xl bg-gold-tint">
                {item.imagePath ? (
                  <img
                    src={item.imagePath}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <span className="grid h-full w-full place-items-center text-gold-400">
                    <LinkIcon className="h-5 w-5" />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[17px] font-bold text-ink">
                  {item.title || "Picture"}
                </p>
                <p className="truncate text-[15px] text-ink/70">
                  {item.site ?? "Picture"}
                </p>
              </div>
              <button
                type="button"
                id={`featured-handle-${item.id}`}
                aria-label={`Move ${item.title || "picture"}, position ${index + 1} of ${order.length}. Use the up and down arrow keys.`}
                onPointerDown={(event) => onDown(event, index)}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(event) => onKey(event, index)}
                className="grid h-12 w-12 shrink-0 cursor-grab touch-none place-items-center rounded-full text-ink/60 active:cursor-grabbing"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <circle cx="9" cy="6" r="1.6" />
                  <circle cx="15" cy="6" r="1.6" />
                  <circle cx="9" cy="12" r="1.6" />
                  <circle cx="15" cy="12" r="1.6" />
                  <circle cx="9" cy="18" r="1.6" />
                  <circle cx="15" cy="18" r="1.6" />
                </svg>
              </button>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => void save()}
        disabled={busy}
        className="btn-main mt-5 min-h-11 w-full py-4"
      >
        {busy ? "Saving…" : "Save order"}
      </button>
    </div>
  );
}
