// Shrinks a picked picture on the phone before it is uploaded: at most 1200 pixels on the long
// side, saved as a JPEG. A phone photo is several megabytes; this brings it to a couple of
// hundred kilobytes, well under the backend's 800 KB limit. It also applies the photo's rotation
// and drops anything else the file carried (such as where it was taken).

const MAX_SIDE = 1200;
const LIMIT_BYTES = 750_000;

// Tries a few sizes and qualities until the result fits.
const ATTEMPTS: { side: number; quality: number }[] = [
  { side: MAX_SIDE, quality: 0.82 },
  { side: MAX_SIDE, quality: 0.6 },
  { side: 900, quality: 0.6 },
  { side: 700, quality: 0.5 },
];

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("no blob"))),
      "image/jpeg",
      quality,
    );
  });
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // "data:image/jpeg;base64,AAAA..." -> "AAAA..."
      const text = String(reader.result);
      resolve(text.slice(text.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** The picture as shrunk JPEG base64 text, or null if the file can't be read as a picture. */
export async function shrinkImage(file: File): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    for (const { side, quality } of ATTEMPTS) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) return null;
      // JPEG has no see-through, so a transparent PNG would turn black without a backdrop.
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await toBlob(canvas, quality);
      if (blob.size <= LIMIT_BYTES) {
        bitmap.close();
        return await toBase64(blob);
      }
    }
    bitmap.close();
    return null;
  } catch {
    return null;
  }
}
