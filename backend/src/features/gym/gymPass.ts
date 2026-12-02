import { eq } from "drizzle-orm";
import { decryptSecret } from "../../common/crypto.ts";
import { db } from "../../common/db/client.ts";
import { gymCredentials } from "../../common/db/schema.ts";
import { SrcAuthError, fetchBarcode, signIn } from "./srcAuth.ts";

// A signed-in Fusion-Token's real lifetime is unknown (see docs/gym-features-design.md): the
// official app's own re-login behavior is the only evidence we have. Kept for a few minutes
// so opening the pass screen doesn't sign in fresh every single time it asks for a barcode
// (about every 12 seconds, matching how often the number itself changes), but short enough
// that a token which has quietly died is noticed soon.
const TOKEN_KEEP_MS = 5 * 60 * 1000;

const tokens = new Map<string, { token: string; at: number }>();

export type GymPassResult =
  | { status: "ready"; barcode: string; username: string }
  | { status: "not_connected" }
  | { status: "failed"; reason: string };

async function recordFailure(memberId: string, reason: string) {
  await db
    .update(gymCredentials)
    .set({ lastFailureAt: new Date(), lastFailureReason: reason })
    .where(eq(gymCredentials.memberId, memberId));
}

async function freshToken(
  memberId: string,
  username: string,
  password: string,
): Promise<string> {
  const token = await signIn(username, password);
  tokens.set(memberId, { token, at: Date.now() });
  return token;
}

/** The member's current barcode, signing in (or re-signing in) as needed. */
export async function getGymPass(memberId: string): Promise<GymPassResult> {
  const [row] = await db
    .select()
    .from(gymCredentials)
    .where(eq(gymCredentials.memberId, memberId))
    .limit(1);
  if (!row) return { status: "not_connected" };

  let password: string;
  try {
    password = decryptSecret(row.encryptedPassword);
  } catch {
    return { status: "failed", reason: "Saved sign-in could not be read" };
  }

  const cached = tokens.get(memberId);
  const useCached = cached && Date.now() - cached.at < TOKEN_KEEP_MS;

  try {
    const token = useCached
      ? cached.token
      : await freshToken(memberId, row.username, password);
    try {
      const barcode = await fetchBarcode(token);
      return { status: "ready", barcode, username: row.username };
    } catch (error) {
      if (
        !(error instanceof SrcAuthError) ||
        error.step !== "barcode-expired"
      ) {
        throw error;
      }
      // The cached token died early: sign in once more before giving up.
      tokens.delete(memberId);
      const retried = await freshToken(memberId, row.username, password);
      return {
        status: "ready",
        barcode: await fetchBarcode(retried),
        username: row.username,
      };
    }
  } catch (error) {
    tokens.delete(memberId);
    const reason =
      error instanceof SrcAuthError ? error.message : "Could not sign in";
    const step = error instanceof SrcAuthError ? error.step : "unknown";
    const detail = error instanceof SrcAuthError ? error.detail : undefined;
    console.error(
      `Gym sign-in failed at step "${step}":`,
      reason,
      detail ? `[${detail}]` : "",
    );
    await recordFailure(memberId, reason);
    return { status: "failed", reason };
  }
}

/** Saves (or replaces) this member's SRC username/password, encrypted. */
export async function saveGymCredentials(
  memberId: string,
  username: string,
  encryptedPassword: string,
) {
  tokens.delete(memberId); // a new password invalidates whatever token was cached
  await db
    .insert(gymCredentials)
    .values({ memberId, username, encryptedPassword })
    .onConflictDoUpdate({
      target: gymCredentials.memberId,
      set: {
        username,
        encryptedPassword,
        lastFailureAt: null,
        lastFailureReason: null,
      },
    });
}

/** Forgets a member's saved SRC sign-in (e.g. they chose to disconnect it). */
export async function removeGymCredentials(memberId: string) {
  tokens.delete(memberId);
  await db.delete(gymCredentials).where(eq(gymCredentials.memberId, memberId));
}
