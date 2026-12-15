import type { FeaturedItem } from "@ttapp/shared";
import { readError } from "../common/readError.ts";

export type ItemResult =
  { ok: true; item: FeaturedItem } | { ok: false; message: string };

async function send(
  method: string,
  path: string,
  body?: unknown,
): Promise<ItemResult> {
  try {
    const res = await fetch(`/api/featured${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    return { ok: true, item: (await res.json()) as FeaturedItem };
  } catch {
    return { ok: false, message: "Can't reach the server." };
  }
}

/** What the add form sends. image is base64 (no "data:" prefix), already shrunk. */
export type NewItem =
  | { kind: "link"; title: string; url: string; image?: string }
  | { kind: "image"; title: string; image: string };

// POST /api/featured. A link sent without a picture gets its page's own preview picture, if it has
// one; that lookup can take a few seconds.
export const addItem = (item: NewItem) => send("POST", "", item);

/** What the edit form sends. image: a new picture, null to take the cover off a link, or left out. */
export type ItemChanges = {
  title?: string;
  url?: string;
  image?: string | null;
};

// PATCH /api/featured/:id
export const editItem = (id: string, changes: ItemChanges) =>
  send("PATCH", `/${id}`, changes);

export type RemoveResult = { ok: true } | { ok: false; message: string };

// DELETE /api/featured/:id
export async function removeItem(id: string): Promise<RemoveResult> {
  try {
    const res = await fetch(`/api/featured/${id}`, { method: "DELETE" });
    if (res.ok) return { ok: true };
    return { ok: false, message: await readError(res) };
  } catch {
    return { ok: false, message: "Can't reach the server." };
  }
}

// PUT /api/featured/order: officers and admins. ids is every item, in the new order.
export async function reorderItems(ids: string[]): Promise<RemoveResult> {
  try {
    const res = await fetch("/api/featured/order", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    if (res.ok) return { ok: true };
    return { ok: false, message: await readError(res) };
  } catch {
    return { ok: false, message: "Can't reach the server." };
  }
}
