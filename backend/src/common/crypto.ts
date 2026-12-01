import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Encrypts a member's SRC password at rest (see features/gym). AES-256-GCM: a random 12-byte
// IV per value, so the same password never produces the same bytes twice, and a 16-byte auth
// tag that makes the stored value unreadable if it's tampered with.
//
// GYM_SRC_ENC_KEY is a base64, 32-byte key kept only in server settings (Render's dashboard and
// the local .env), never in the repository. Losing it means every saved SRC login must be
// re-entered; rotating it means the same.

function key(): Buffer {
  const encoded = process.env.GYM_SRC_ENC_KEY;
  if (!encoded) throw new Error("GYM_SRC_ENC_KEY is not set");
  const buf = Buffer.from(encoded, "base64");
  if (buf.length !== 32) {
    throw new Error("GYM_SRC_ENC_KEY must decode to 32 bytes");
  }
  return buf;
}

/** Encrypts `plain`. The result is safe to store as text (base64 of iv + tag + ciphertext). */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ciphertext]).toString("base64");
}

/** Reverses encryptSecret. Throws if the key is wrong or the value was tampered with. */
export function decryptSecret(stored: string): string {
  const raw = Buffer.from(stored, "base64");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const ciphertext = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}
