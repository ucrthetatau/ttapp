// Checking a picture before it is stored. The bytes are looked at, never the name or the type
// the sender claims: a file is accepted only if it really starts like a JPEG, PNG or WebP. That
// also keeps SVG (which can carry scripts) and anything else out, and the type we serve is
// the one we found, not one someone supplied.

/** The biggest picture we store, in bytes. The phone shrinks first, so real ones are far smaller. */
export const MAX_IMAGE_BYTES = 800_000;

export type ImageType = "image/jpeg" | "image/png" | "image/webp";

/** What kind of picture these bytes are, or null if they are not a picture we accept. */
export function sniffImage(bytes: Buffer): ImageType | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }
  if (
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export type StoredImage = { data: Buffer; type: ImageType };

/** An uploaded picture (sent as base64) checked and ready to store, or null if it is not acceptable. */
export function readUploadedImage(base64: string): StoredImage | null {
  const data = Buffer.from(base64, "base64");
  if (data.length === 0 || data.length > MAX_IMAGE_BYTES) return null;
  const type = sniffImage(data);
  return type ? { data, type } : null;
}
