// Push notifications: a message to a member's phone or computer even when the app is closed.
// It goes through the browser's own push service (Google, Apple, Mozilla or Microsoft, whoever
// made that browser) using the Web Push standard. We sign each message with our private key,
// and encrypt it so only the target browser can read it. The service worker there shows it.
//
// Like the doorbell (doorbell.ts), sending is best effort: it never throws and callers do not
// wait for it, so a slow or broken push service can never stop a vote from opening or a post
// from saving. It quietly does nothing when the keys are not set, which is what happens on a
// machine without them.
//
// Who is asked is decided here, in the backend, from the database. The browser only ever
// says "send me notifications"; it never chooses what it is sent.
import type { PushPayload } from "@ttapp/shared";
import { and, eq, isNull, ne, notInArray, sql } from "drizzle-orm";
import webpush from "web-push";
import { db } from "./db/client.ts";
import { members, pushSubscriptions } from "./db/schema.ts";
import { notPotentialNewMember } from "./pnm.ts";
import { memberCanAnswerVotes } from "./voters.ts";

// A push service that does not answer must not hold our server for long.
const SEND_TIMEOUT_MS = 5000;
// If a phone is off, the push service keeps the message this long, then drops it. An hour:
// "a vote just opened" is useless the next morning.
const KEEP_FOR_SECONDS = 3600;

/**
 * How a message travels. The default (normal priority, kept an hour) suits messages sent the
 * moment something happens. The clock-driven ones (birthdays, the morning events) go out while
 * phones sleep: at normal priority an idle iPhone may hold a message for later, and after an
 * hour Apple throws it away unseen, so those ask for high priority and a longer keep.
 */
export type Delivery = { urgency: "high" | "normal"; keepForSeconds: number };
const IMMEDIATE: Delivery = {
  urgency: "normal",
  keepForSeconds: KEEP_FOR_SECONDS,
};

let configured = false;

// Gives the library our keys the first time it is needed. Returns false (and does nothing)
// when they are missing or invalid.
function configure(): boolean {
  if (configured) return true;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return false;
  try {
    // The subject is a contact address (mailto: or https:) the push services can reach if our
    // server ever misbehaves.
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configured = true;
  } catch (error) {
    console.error("Push: the keys or contact address are not valid", error);
  }
  return configured;
}

/** The public key a browser needs to subscribe, or null when push is not set up here. */
export function pushPublicKey(): string | null {
  return configure() ? process.env.VAPID_PUBLIC_KEY! : null;
}

type Target = { id: string; endpoint: string; p256dh: string; auth: string };

// Returns how many devices the push service accepted the message for (callers that only
// announce things ignore it; the dues reminder reports it back to the officer).
async function sendToTargets(
  targets: Target[],
  payload: PushPayload,
  delivery: Delivery = IMMEDIATE,
): Promise<number> {
  if (targets.length === 0 || !configure()) return 0;
  const text = JSON.stringify(payload);

  const results = await Promise.all(
    targets.map(async (target) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: target.endpoint,
            keys: { p256dh: target.p256dh, auth: target.auth },
          },
          text,
          {
            TTL: Math.max(60, Math.round(delivery.keepForSeconds)),
            urgency: delivery.urgency,
            timeout: SEND_TIMEOUT_MS,
          },
        );
        return true;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          // The push service says this browser is gone (app uninstalled, permission taken
          // back). Forget it so we stop trying. The next sign-in on that device re-adds it.
          await db
            .delete(pushSubscriptions)
            .where(eq(pushSubscriptions.id, target.id));
        } else {
          // Not the endpoint: it is a private address, so only the status is logged.
          console.error(`Push: could not send (status ${status ?? "none"})`);
        }
        return false;
      }
    }),
  );
  return results.filter(Boolean).length;
}

const targetColumns = {
  id: pushSubscriptions.id,
  endpoint: pushSubscriptions.endpoint,
  p256dh: pushSubscriptions.p256dh,
  auth: pushSubscriptions.auth,
};

/** A vote just opened: tell every member who can answer it. */
export async function pushVoteOpened(
  voteId: string,
  title: string,
): Promise<void> {
  try {
    const targets = await db
      .select(targetColumns)
      .from(pushSubscriptions)
      .innerJoin(members, eq(members.id, pushSubscriptions.memberId))
      .where(memberCanAnswerVotes);
    await sendToTargets(
      targets,
      {
        title: "A vote just opened",
        body: title,
        url: "/votes",
        tag: `vote-${voteId}`,
        // Never silent: on iPhone a push that shows nothing can get the subscription cancelled,
        // and this is the one message a member must not stop receiving.
        alwaysShow: true,
      },
      // Votes are time-sensitive, so ask the push service to deliver right away.
      { ...IMMEDIATE, urgency: "high" },
    );
  } catch (error) {
    console.error("Push: could not send the vote notification", error);
  }
}

// A lock screen shows only a few words; the full post is one tap away.
function snippet(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 120 ? `${flat.slice(0, 119)}…` : flat;
}

/** A new post: tell every active brother except the person who wrote it. */
export async function pushNewPost(
  postId: string,
  authorId: string,
  authorName: string | null,
  title: string,
): Promise<void> {
  try {
    const targets = await db
      .select(targetColumns)
      .from(pushSubscriptions)
      .innerJoin(members, eq(members.id, pushSubscriptions.memberId))
      .where(
        and(
          isNull(members.removedAt),
          notPotentialNewMember, // they cannot read posts
          ne(members.id, authorId),
        ),
      );
    await sendToTargets(
      targets,
      {
        title: `New announcement from ${authorName ?? "a member"}`,
        body: snippet(title),
        url: "/posts",
        tag: `post-${postId}`,
      },
      IMMEDIATE,
    );
  } catch (error) {
    console.error("Push: could not send the post notification", error);
  }
}

/** A new Featured item: tell every active brother except the person who added it. */
export async function pushNewFeatured(
  itemId: string,
  authorId: string,
  authorName: string | null,
  title: string,
): Promise<void> {
  try {
    const targets = await db
      .select(targetColumns)
      .from(pushSubscriptions)
      .innerJoin(members, eq(members.id, pushSubscriptions.memberId))
      .where(
        and(
          isNull(members.removedAt),
          notPotentialNewMember, // they see Featured but are only told once, when it opened to them
          ne(members.id, authorId),
        ),
      );
    await sendToTargets(
      targets,
      {
        title: "New in Featured",
        body: title
          ? snippet(title)
          : `${authorName ?? "A member"} added a picture`,
        url: "/",
        tag: `featured-${itemId}`,
      },
      IMMEDIATE,
    );
  } catch (error) {
    console.error("Push: could not send the featured notification", error);
  }
}

/** A member announced an offer: tell every active brother except them. Names no company. */
export async function pushOfferShout(
  shoutId: string,
  memberId: string,
  memberName: string | null,
): Promise<void> {
  try {
    const targets = await db
      .select(targetColumns)
      .from(pushSubscriptions)
      .innerJoin(members, eq(members.id, pushSubscriptions.memberId))
      .where(
        and(
          isNull(members.removedAt),
          notPotentialNewMember, // they have no Leaderboard
          ne(members.id, memberId),
        ),
      );
    await sendToTargets(
      targets,
      {
        title: "Internship offer!",
        body: `${memberName ?? "A brother"} just got an internship offer. Congratulate them.`,
        url: "/leaderboard",
        tag: `offer-${shoutId}`,
      },
      IMMEDIATE,
    );
  } catch (error) {
    console.error("Push: could not send the offer notification", error);
  }
}

/**
 * One message to one member, on every device they turned notifications on for. Returns how
 * many devices accepted it (0 when they have none or push is not set up). Used by the dues
 * reminder, where each member gets their own amount.
 */
export async function pushToMember(
  memberId: string,
  payload: PushPayload,
  delivery: Delivery = IMMEDIATE,
): Promise<number> {
  try {
    const targets = await db
      .select(targetColumns)
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.memberId, memberId));
    return await sendToTargets(targets, payload, delivery);
  } catch (error) {
    console.error("Push: could not send the reminder", error);
    return 0;
  }
}

/**
 * One message to a whole group: every active brother, or every active Potential New Member,
 * except the members named in `exceptIds` (the birthday person gets their own message). Used by
 * the clock-driven notifications. Returns how many devices accepted it.
 */
export async function pushToAudience(
  audience: "brothers" | "pnm",
  exceptIds: string[],
  payload: PushPayload,
  delivery: Delivery = IMMEDIATE,
): Promise<number> {
  try {
    const targets = await db
      .select(targetColumns)
      .from(pushSubscriptions)
      .innerJoin(members, eq(members.id, pushSubscriptions.memberId))
      .where(
        and(
          isNull(members.removedAt),
          audience === "brothers"
            ? notPotentialNewMember
            : sql`not (${notPotentialNewMember})`,
          exceptIds.length > 0 ? notInArray(members.id, exceptIds) : undefined,
        ),
      );
    return await sendToTargets(targets, payload, delivery);
  } catch (error) {
    console.error("Push: could not send the group notification", error);
    return 0;
  }
}

/** One-time: tell every Potential New Member that Featured is now on their Home. */
export async function pushFeaturedOpenedToPnm(): Promise<number> {
  const targets = await db
    .select(targetColumns)
    .from(pushSubscriptions)
    .innerJoin(members, eq(members.id, pushSubscriptions.memberId))
    .where(and(isNull(members.removedAt), sql`not (${notPotentialNewMember})`));
  return sendToTargets(
    targets,
    {
      title: "Featured is now on your Home",
      body: "See what the chapter is featuring right now.",
      url: "/",
      tag: "featured-pnm-open",
    },
    IMMEDIATE,
  );
}
