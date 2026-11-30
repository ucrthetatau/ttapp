// Finding a link's preview picture (the og:image a site names for sharing). The backend fetches
// an address a member typed, which is the classic way to trick a server into reaching places
// only it can reach (its own network, cloud metadata). So every step is locked down:
//   - https only, port 443 only, no credentials in the address;
//   - the address the name resolves to is checked AT CONNECT TIME (not before), so a name that
//     answers differently the second time cannot slip past;
//   - only public internet addresses are allowed (private, loopback, link-local and other
//     special ranges are refused), for every redirect too;
//   - at most 3 redirects, a short total time, small size caps, no compression;
//   - the picture must really be a JPEG, PNG or WebP (see image.ts).
// Any failure just means "no preview": the caller shows the plain card instead.
import { lookup as dnsLookup } from "node:dns";
import https from "node:https";
import net from "node:net";
import type { LookupFunction } from "node:net";
import { MAX_IMAGE_BYTES, sniffImage } from "./image.ts";
import type { StoredImage } from "./image.ts";

const TOTAL_MS = 6000;
const MAX_HTML_BYTES = 400_000; // the preview tags are in the head, near the top
const MAX_REDIRECTS = 3;

/** True for an address on the public internet; false for anything private or special. */
export function isPublicIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isPublicV4(ip);
  if (family === 6) {
    const lower = ip.toLowerCase();
    // An IPv4 address wearing IPv6 clothes: judge the IPv4 part.
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPublicV4(mapped[1]);
    // Only global unicast (2000::/3) can be public, minus ranges that are not real hosts or
    // that tunnel to IPv4: documentation, Teredo and 6to4.
    const first = parseInt(lower.split(":")[0] || "0", 16);
    if (first < 0x2000 || first > 0x3fff) return false;
    if (lower.startsWith("2001:db8:") || lower.startsWith("2001:0:")) {
      return false;
    }
    if (lower.startsWith("2002:")) return false;
    return true;
  }
  return false;
}

function isPublicV4(ip: string): boolean {
  const [a, b, c] = ip.split(".").map(Number);
  if (a === 0 || a === 10 || a === 127) return false;
  if (a >= 224) return false; // multicast and reserved
  if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
  if (a === 169 && b === 254) return false; // link-local, incl. cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0 && c === 0) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  return true;
}

// Used as the connection's name lookup, so the check happens on the very address that gets
// connected to.
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(
    hostname,
    { family: options.family, hints: options.hints, all: true },
    (error, addresses) => {
      if (error) {
        callback(error, "", 0);
        return;
      }
      if (
        addresses.length === 0 ||
        addresses.some((a) => !isPublicIp(a.address))
      ) {
        callback(new Error("Address not allowed"), "", 0);
        return;
      }
      if (options.all) {
        callback(null, addresses);
      } else {
        callback(null, addresses[0].address, addresses[0].family);
      }
    },
  );
};

type Reply = {
  status: number;
  location: string | null;
  type: string;
  body: Buffer;
};

// One request, no redirects. If the body passes maxBytes: keep what we have (truncate) or fail.
function getOnce(
  url: URL,
  accept: string,
  maxBytes: number,
  truncate: boolean,
  deadline: number,
): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const left = deadline - Date.now();
    if (left <= 0) {
      reject(new Error("Out of time"));
      return;
    }
    if (url.protocol !== "https:" || (url.port && url.port !== "443")) {
      reject(new Error("Only https on the normal port"));
      return;
    }
    if (url.username || url.password) {
      reject(new Error("No credentials in the address"));
      return;
    }
    const host = url.hostname.replace(/^\[|\]$/g, "");
    // A literal IP skips the name lookup, so judge it here.
    if (net.isIP(host) && !isPublicIp(host)) {
      reject(new Error("Address not allowed"));
      return;
    }

    let settled = false;
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };

    const req = https.get(
      url,
      {
        lookup: safeLookup,
        agent: false,
        signal: AbortSignal.timeout(left),
        headers: {
          Accept: accept,
          "Accept-Encoding": "identity",
          "User-Agent": "Mozilla/5.0 (compatible; link-preview)",
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        const reply = (): Reply => ({
          status: res.statusCode ?? 0,
          location:
            typeof res.headers.location === "string"
              ? res.headers.location
              : null,
          type: String(res.headers["content-type"] ?? "").toLowerCase(),
          body: Buffer.concat(chunks),
        });
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            res.destroy();
            settle(() =>
              truncate ? resolve(reply()) : reject(new Error("Too big")),
            );
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => settle(() => resolve(reply())));
        res.on("error", (error) => settle(() => reject(error)));
      },
    );
    req.on("error", (error) => settle(() => reject(error)));
  });
}

// Follows up to MAX_REDIRECTS redirects; every hop goes through the same checks.
async function get(
  start: URL,
  accept: string,
  maxBytes: number,
  truncate: boolean,
  deadline: number,
): Promise<{ reply: Reply; finalUrl: URL }> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const reply = await getOnce(url, accept, maxBytes, truncate, deadline);
    if (reply.status >= 300 && reply.status < 400 && reply.location) {
      url = new URL(reply.location, url);
      continue;
    }
    return { reply, finalUrl: url };
  }
  throw new Error("Too many redirects");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'");
}

/** The preview picture address a page names (og:image, else twitter:image), or null. */
export function findPreviewAddress(html: string): string | null {
  const wanted = ["og:image", "og:image:secure_url", "twitter:image"];
  const found = new Map<string, string>();
  for (const tag of html.match(/<meta\s[^>]*>/gi) ?? []) {
    const attrs = new Map<string, string>();
    for (const m of tag.matchAll(
      /([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,
    )) {
      attrs.set(m[1].toLowerCase(), m[2] ?? m[3] ?? "");
    }
    const name = (attrs.get("property") ?? attrs.get("name") ?? "")
      .trim()
      .toLowerCase();
    const content = attrs.get("content");
    if (content && wanted.includes(name) && !found.has(name)) {
      found.set(name, decodeEntities(content.trim()));
    }
  }
  for (const name of wanted) {
    const value = found.get(name);
    if (value) return value;
  }
  return null;
}

/** The page's preview picture, ready to store, or null for any reason at all. Never throws. */
export async function fetchPreviewImage(
  address: string,
): Promise<StoredImage | null> {
  try {
    const deadline = Date.now() + TOTAL_MS;
    const page = await get(
      new URL(address),
      "text/html",
      MAX_HTML_BYTES,
      true,
      deadline,
    );
    if (page.reply.status !== 200 || !page.reply.type.includes("html")) {
      return null;
    }
    const named = findPreviewAddress(page.reply.body.toString("utf8"));
    if (!named) return null;

    const picture = await get(
      new URL(named, page.finalUrl),
      "image/jpeg,image/png,image/webp",
      MAX_IMAGE_BYTES,
      false,
      deadline,
    );
    if (picture.reply.status !== 200) return null;
    const type = sniffImage(picture.reply.body);
    return type ? { data: picture.reply.body, type } : null;
  } catch {
    return null;
  }
}
