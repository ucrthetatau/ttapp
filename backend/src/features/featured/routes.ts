import { FEATURED_MAX } from "@ttapp/shared";
import type { FeaturedItem, FeaturedResponse, Role } from "@ttapp/shared";
import { and, asc, count, eq, gt, isNull, max, min, sql } from "drizzle-orm";
import { Router } from "express";
import type { Response } from "express";
import { z } from "zod";
import { requireLogin } from "../../common/auth.ts";
import { db } from "../../common/db/client.ts";
import { featuredItems } from "../../common/db/schema.ts";
import { ringFeatured } from "../../common/doorbell.ts";
import { can, requirePermission } from "../../common/permissions.ts";
import { pushNewFeatured } from "../../common/push.ts";
import { validateBody } from "../../common/validate.ts";
import { readUploadedImage } from "./image.ts";
import type { StoredImage } from "./image.ts";
import { fetchPreviewImage } from "./preview.ts";

export const featuredRouter = Router();

const FULL_MESSAGE =
  "Featured is full. It holds 5 items; once one is removed, you can add yours.";
const WEEK = sql`interval '7 days'`;

// What a list row needs. The picture bytes are never selected here (they are big): only
// whether there is one.
const listColumns = {
  id: featuredItems.id,
  createdBy: featuredItems.createdBy,
  kind: featuredItems.kind,
  title: featuredItems.title,
  url: featuredItems.url,
  hasImage: sql<boolean>`${featuredItems.imageData} is not null`,
  editedAt: featuredItems.editedAt,
  createdAt: featuredItems.createdAt,
};
type Row = {
  id: string;
  createdBy: string;
  kind: string;
  title: string;
  url: string | null;
  hasImage: boolean;
  editedAt: Date | null;
  createdAt: Date;
};

function toItem(row: Row, memberId: string, roles: Role[]): FeaturedItem {
  const mine = row.createdBy === memberId;
  return {
    id: row.id,
    kind: row.kind === "image" ? "image" : "link",
    title: row.title,
    url: row.url,
    site: row.url ? new URL(row.url).hostname.replace(/^www\./, "") : null,
    // The version in the address makes a changed picture load fresh instead of from cache.
    imagePath: row.hasImage
      ? `/api/featured/${row.id}/image?v=${(row.editedAt ?? row.createdAt).getTime()}`
      : null,
    createdAt: row.createdAt.toISOString(),
    canEdit: mine && can(roles, "featured.manageOwn"),
    canDelete:
      (mine && can(roles, "featured.manageOwn")) ||
      can(roles, "featured.removeAny"),
  };
}

// When this member may add their next item: a week after their newest add in the last 7 days
// (deleted ones count too), or null if they may add now. A member gets one new item per rolling
// 7 days.
async function nextAddAt(
  reader: Pick<typeof db, "select">,
  memberId: string,
): Promise<Date | null> {
  const [row] = await reader
    .select({ first: min(featuredItems.createdAt) })
    .from(featuredItems)
    .where(
      and(
        eq(featuredItems.createdBy, memberId),
        gt(featuredItems.createdAt, sql`now() - ${WEEK}`),
      ),
    );
  if (!row?.first) return null;
  return new Date(row.first.getTime() + 7 * 24 * 60 * 60 * 1000);
}

// How many items are up right now (removed ones do not count).
async function liveCount(reader: Pick<typeof db, "select">): Promise<number> {
  const [row] = await reader
    .select({ n: count() })
    .from(featuredItems)
    .where(isNull(featuredItems.deletedAt));
  return row?.n ?? 0;
}

// GET /api/featured: the items in the order officers set (new ones join the back), and when the caller may add another. There are never more
// than FEATURED_MAX.
featuredRouter.get(
  "/",
  requireLogin,
  requirePermission("featured.view"),
  async (req, res) => {
    const { member, roles } = req.auth!;
    const rows = await db
      .select(listColumns)
      .from(featuredItems)
      .where(isNull(featuredItems.deletedAt))
      .orderBy(asc(featuredItems.position), asc(featuredItems.createdAt))
      .limit(FEATURED_MAX);
    const wait = can(roles, "featured.unlimited")
      ? null
      : await nextAddAt(db, member.id);
    const body: FeaturedResponse = {
      items: rows.map((row) => toItem(row, member.id, roles)),
      // A date already in the past means "now".
      nextAddAt:
        wait && wait.getTime() > Date.now() ? wait.toISOString() : null,
      canReorder: can(roles, "featured.reorder"),
    };
    res.json(body);
  },
);

// GET /api/featured/:id/image: the picture. Behind login like everything else. It is served
// as the type we found by looking at the bytes, and locked down so a browser can only draw it.
featuredRouter.get(
  "/:id/image",
  requireLogin,
  requirePermission("featured.view"),
  async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) {
      res.status(404).json({ error: "Picture not found" });
      return;
    }
    const [row] = await db
      .select({
        data: featuredItems.imageData,
        type: featuredItems.imageType,
      })
      .from(featuredItems)
      .where(
        and(eq(featuredItems.id, id.data), isNull(featuredItems.deletedAt)),
      );
    if (!row?.data || !row.type) {
      res.status(404).json({ error: "Picture not found" });
      return;
    }
    res.set({
      "Content-Type": row.type,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      // The address carries a version, so a changed picture has a new address.
      "Cache-Control": "private, max-age=86400",
    });
    res.send(row.data);
  },
);

// An address people tap: https only, in lowercase (the database rule says the same).
const addressField = z
  .string()
  .trim()
  .max(2000, "That web address is too long")
  .pipe(
    z.url({
      protocol: /^https$/,
      error: "Enter a web address that starts with https://",
    }),
  )
  .refine((url) => url.startsWith("https://"), {
    error: 'Start the address with "https://" in lowercase',
  });

const titleField = z
  .string()
  .trim()
  .min(1, "Enter a title")
  .max(80, "Keep the title to 80 characters or fewer");

// A picture on its own may have no title (it is stored as an empty string).
const optionalTitleField = z
  .string()
  .trim()
  .max(80, "Keep the title to 80 characters or fewer");

// A picture arrives as base64 text (about 4/3 the size of the bytes), already shrunk by the phone.
const pictureField = z.string().max(1_100_000, "That picture is too big");

const addBody = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("link"),
    title: titleField,
    url: addressField,
    image: pictureField.optional(), // a cover; without one we look for the page's own
  }),
  z.object({
    kind: z.literal("image"),
    title: optionalTitleField.default(""),
    image: pictureField,
  }),
]);

const BAD_PICTURE = "Use a JPEG, PNG or WebP picture under 800 KB";

// POST /api/featured: adds an item. Featured holds at most FEATURED_MAX items, for everyone.
// Members get one a week; officers and admins have no weekly limit.
featuredRouter.post(
  "/",
  requireLogin,
  requirePermission("featured.add"),
  validateBody(addBody),
  async (req, res) => {
    const { member, roles } = req.auth!;
    const body = req.body as z.infer<typeof addBody>;
    const unlimited = can(roles, "featured.unlimited");

    // Check first, cheaply, so a refused add does not trigger a page fetch.
    if ((await liveCount(db)) >= FEATURED_MAX) {
      res.status(409).json({ error: FULL_MESSAGE });
      return;
    }
    if (!unlimited && (await refuseIfLimited(res, db, member.id))) return;

    let image: StoredImage | null = null;
    if (body.image !== undefined) {
      image = readUploadedImage(body.image);
      if (!image) {
        res.status(400).json({ error: BAD_PICTURE });
        return;
      }
    } else if (body.kind === "link") {
      image = await fetchPreviewImage(body.url); // null when there is none; never throws
    }

    const created = await db.transaction(async (tx) => {
      // One add at a time, so two taps at once cannot both pass the checks below (the room
      // left, and a member's week). It also covers two different people taking the last spot.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('featured-add'))`,
      );
      if ((await liveCount(tx)) >= FEATURED_MAX) return "full" as const;
      if (!unlimited) {
        const wait = await nextAddAt(tx, member.id);
        if (wait && wait.getTime() > Date.now()) return wait;
      }
      const [last] = await tx
        .select({ top: max(featuredItems.position) })
        .from(featuredItems)
        .where(isNull(featuredItems.deletedAt));
      const [row] = await tx
        .insert(featuredItems)
        .values({
          position: (last?.top ?? 0) + 1, // the back of the row
          createdBy: member.id,
          kind: body.kind,
          title: body.title,
          url: body.kind === "link" ? body.url : null,
          imageData: image?.data ?? null,
          imageType: image?.type ?? null,
        })
        .returning(listColumns);
      return row;
    });

    if (created === "full") {
      res.status(409).json({ error: FULL_MESSAGE });
      return;
    }
    if (created instanceof Date) {
      res.status(429).json({
        error: "You can add one featured item a week",
        nextAddAt: created.toISOString(),
      });
      return;
    }
    const item: FeaturedItem = toItem(created, member.id, roles);
    res.status(201).json(item);
    void ringFeatured("featured-changed"); // never throws
    void pushNewFeatured(created.id, member.id, member.name, created.title); // never throws
  },
);

async function refuseIfLimited(
  res: Response,
  reader: Pick<typeof db, "select">,
  memberId: string,
): Promise<boolean> {
  const wait = await nextAddAt(reader, memberId);
  if (!wait || wait.getTime() <= Date.now()) return false;
  res.status(429).json({
    error: "You can add one featured item a week",
    nextAddAt: wait.toISOString(),
  });
  return true;
}

// What an edit may change. For a link: the title, the address, and the cover (a new picture, or
// null to remove it). For an image: the title and the picture. Changing a link's address without
// sending a cover looks for the new page's own preview picture.
const editBody = z
  .object({
    title: optionalTitleField.optional(), // a link still needs one: checked below
    url: addressField.optional(),
    image: pictureField.nullable().optional(),
  })
  .refine(
    (b) =>
      b.title !== undefined || b.url !== undefined || b.image !== undefined,
    {
      error: "Nothing to change",
    },
  );

const orderBody = z.object({ ids: z.array(z.uuid()).max(FEATURED_MAX) });

// PUT /api/featured/order: officers and admins set the order. The list must name exactly the
// items that are up right now (so a stale screen cannot drop or resurrect one).
featuredRouter.put(
  "/order",
  requireLogin,
  requirePermission("featured.reorder"),
  validateBody(orderBody),
  async (req, res) => {
    const { ids } = req.body as z.infer<typeof orderBody>;
    const ok = await db.transaction(async (tx) => {
      // The same lock as adding, so an add cannot slip in between the check and the writes.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('featured-add'))`,
      );
      const live = await tx
        .select({ id: featuredItems.id })
        .from(featuredItems)
        .where(isNull(featuredItems.deletedAt));
      const liveIds = new Set(live.map((row) => row.id));
      if (
        new Set(ids).size !== ids.length ||
        ids.length !== liveIds.size ||
        !ids.every((id) => liveIds.has(id))
      ) {
        return false;
      }
      for (const [index, id] of ids.entries()) {
        await tx
          .update(featuredItems)
          .set({ position: index + 1 })
          .where(eq(featuredItems.id, id));
      }
      return true;
    });
    if (!ok) {
      res.status(409).json({
        error: "Featured changed while you were reordering. Try again.",
      });
      return;
    }
    res.status(204).end();
    void ringFeatured("featured-changed");
  },
);

// PATCH /api/featured/:id: edits your own item.
featuredRouter.patch(
  "/:id",
  requireLogin,
  requirePermission("featured.manageOwn"),
  validateBody(editBody),
  async (req, res) => {
    const { member, roles } = req.auth!;
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) {
      res.status(404).json({ error: "Item not found" });
      return;
    }
    const body = req.body as z.infer<typeof editBody>;

    const [current] = await db
      .select({
        createdBy: featuredItems.createdBy,
        kind: featuredItems.kind,
        url: featuredItems.url,
      })
      .from(featuredItems)
      .where(
        and(eq(featuredItems.id, id.data), isNull(featuredItems.deletedAt)),
      );
    if (!current) {
      res.status(404).json({ error: "Item not found" });
      return;
    }
    if (current.createdBy !== member.id) {
      res.status(403).json({ error: "You can only edit your own items" });
      return;
    }

    const isLink = current.kind === "link";
    if (isLink && body.title === "") {
      res.status(400).json({ error: "Enter a title" });
      return;
    }
    if (!isLink && (body.url !== undefined || body.image === null)) {
      res.status(400).json({ error: "A picture item needs its picture" });
      return;
    }

    const changes: Partial<typeof featuredItems.$inferInsert> = {
      editedAt: new Date(),
    };
    if (body.title !== undefined) changes.title = body.title;

    let image: StoredImage | null | undefined; // undefined = leave the picture alone
    if (typeof body.image === "string") {
      image = readUploadedImage(body.image);
      if (!image) {
        res.status(400).json({ error: BAD_PICTURE });
        return;
      }
    } else if (body.image === null) {
      image = null;
    } else if (isLink && body.url !== undefined && body.url !== current.url) {
      image = await fetchPreviewImage(body.url);
    }
    if (isLink && body.url !== undefined) changes.url = body.url;
    if (image !== undefined) {
      changes.imageData = image?.data ?? null;
      changes.imageType = image?.type ?? null;
    }

    const [row] = await db
      .update(featuredItems)
      .set(changes)
      .where(
        and(eq(featuredItems.id, id.data), isNull(featuredItems.deletedAt)),
      )
      .returning(listColumns);
    if (!row) {
      res.status(404).json({ error: "Item not found" });
      return;
    }
    const item: FeaturedItem = toItem(row, member.id, roles);
    res.json(item);
    void ringFeatured("featured-changed");
  },
);

// DELETE /api/featured/:id: takes an item down. Whoever added it, and officers and admins.
// The row stays (so it still counts toward the weekly limit) but the picture is erased.
featuredRouter.delete(
  "/:id",
  requireLogin,
  requirePermission("featured.view"),
  async (req, res) => {
    const { member, roles } = req.auth!;
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) {
      res.status(404).json({ error: "Item not found" });
      return;
    }
    const [current] = await db
      .select({ createdBy: featuredItems.createdBy })
      .from(featuredItems)
      .where(
        and(eq(featuredItems.id, id.data), isNull(featuredItems.deletedAt)),
      );
    if (!current) {
      res.status(404).json({ error: "Item not found" });
      return;
    }
    const mine =
      current.createdBy === member.id && can(roles, "featured.manageOwn");
    if (!mine && !can(roles, "featured.removeAny")) {
      res.status(403).json({ error: "Not allowed" });
      return;
    }
    await db
      .update(featuredItems)
      .set({ deletedAt: new Date(), imageData: null, imageType: null })
      .where(
        and(eq(featuredItems.id, id.data), isNull(featuredItems.deletedAt)),
      );
    res.status(204).end();
    void ringFeatured("featured-changed");
  },
);
