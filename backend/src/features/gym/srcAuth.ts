// Signs a member in to UCR's SRC system (via UCR's CAS) and fetches their rotating gym
// barcode. Reverse-engineered from the official UCRSRC app's own traffic (see
// docs/gym-features-design.md) -- not a documented API, so any step here can start failing if
// the vendor (Innosoft Fusion) or UCR's CAS changes anything, with no notice. Every failure
// becomes a SrcAuthError; callers fall back to a link out to the official app rather than show
// an error.
//
// The chain, one cookie jar per host (auth.ucr.edu and innosoftfusiongo.com never share
// cookies, same as a real browser):
//   1. GET  innosoftfusiongo.com/sso/login/login-start.php?id=124   (starts the session)
//   2. GET  auth.ucr.edu/cas/login?service=...                      (the CAS login page)
//   3. POST auth.ucr.edu/cas/login?service=...  username+password+execution
//   4. GET  innosoftfusiongo.com/sso/login/login-process-cas.php?ticket=...
//   5. POST innosoftfusiongo.com/sso/login/login-finish.php         -> Fusion-Token header
//   6. GET  innosoftfusiongo.com/sso/api/barcode.php?id=124  with that Bearer token
//
// Step 5's exact request body was not captured (see the design doc's Spike result); this
// sends what step 4's page hands back, best-effort. If sign-in fails at exactly this step,
// that field is the first thing to check against a fresh capture.

const INNOSOFT = "https://innosoftfusiongo.com";
const APP_ID = "124"; // UCR's app id in Innosoft Fusion's system, seen in every capture

export class SrcAuthError extends Error {
  constructor(
    message: string,
    readonly step: string,
    // For the server log only, never sent to the app: which host and what the network said
    // ("auth.ucr.edu: TimeoutError ..."). It holds no password, ticket or token.
    readonly detail?: string,
  ) {
    super(message);
  }
}

// What a failed fetch actually was, in one line for the log: the error's own name and message
// plus the underlying cause (Node's fetch wraps the real reason, such as ECONNRESET or a
// connect timeout, in `cause`). The host comes from the caller; the full address is never
// logged because it can carry a sign-in ticket.
function describeFetchError(host: string, error: unknown): string {
  if (!(error instanceof Error)) return `${host}: unknown error`;
  const cause = error.cause as
    { code?: string; name?: string; message?: string } | undefined;
  const why = cause
    ? ` | cause: ${[cause.code, cause.name, cause.message].filter(Boolean).join(" ")}`
    : "";
  return `${host}: ${error.name}: ${error.message}${why}`;
}

// A tiny per-host cookie jar: good enough for this one chain, not a general HTTP client.
class CookieJar {
  private byName = new Map<string, string>();

  absorb(res: Response) {
    for (const set of res.headers.getSetCookie()) {
      const pair = set.split(";", 1)[0];
      const eq = pair.indexOf("=");
      if (eq > 0) this.byName.set(pair.slice(0, eq), pair.slice(eq + 1));
    }
  }

  header(): string {
    return [...this.byName.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

async function get(
  url: string,
  jar: CookieJar,
  step: string,
): Promise<{ res: Response; body: string }> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Cookie: jar.header() },
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new SrcAuthError(
      "Could not reach the SRC system",
      step,
      describeFetchError(new URL(url).host, error),
    );
  }
  jar.absorb(res);
  const body = res.status < 300 ? await res.text() : "";
  return { res, body };
}

// Follows a chain of redirects across hosts, moving to the right cookie jar at each hop, and
// returns the final GET's response and body. `jars` is keyed by hostname.
async function followRedirects(
  start: string,
  jars: Map<string, CookieJar>,
  step: string,
  maxHops = 5,
): Promise<{ res: Response; body: string; url: string }> {
  let url = start;
  for (let hop = 0; hop < maxHops; hop++) {
    const host = new URL(url).host;
    let jar = jars.get(host);
    if (!jar) {
      jar = new CookieJar();
      jars.set(host, jar);
    }
    const { res, body } = await get(url, jar, step);
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new SrcAuthError("Redirect with no address", step);
      url = new URL(location, url).toString();
      continue;
    }
    return { res, body, url };
  }
  throw new SrcAuthError("Too many redirects", step);
}

// Scrapes a hidden <input name="..." value="..."> from a CAS login page -- the CSRF-style
// "execution" field every CAS form carries. Apereo CAS also wants _eventId=submit alongside
// username/password.
function scrapeHiddenField(html: string, name: string): string | null {
  const m = new RegExp(`name=["']${name}["'][^>]*value=["']([^"']*)["']`).exec(
    html,
  );
  if (m) return m[1]!;
  // Some CAS themes put value before name.
  const m2 = new RegExp(`value=["']([^"']*)["'][^>]*name=["']${name}["']`).exec(
    html,
  );
  return m2 ? m2[1]! : null;
}

// Scrapes the first hidden <input value="..."> with no name check -- the vendor's own pages
// hand a token forward this way (see login-finish.php's response, which does the same thing
// for the Fusion-Token). Used for whatever login-process-cas.php hands to login-finish.php.
function scrapeFirstHiddenValue(html: string): string | null {
  const m = /<input\s+hidden\s+value="([^"]*)"/.exec(html);
  return m ? m[1]! : null;
}

/** Signs in and returns a Fusion-Token good for some unknown, possibly short, lifetime. */
export async function signIn(
  username: string,
  password: string,
): Promise<string> {
  const jars = new Map<string, CookieJar>();

  // 1. Start the session. This is a page with two sign-in choices (NetID via CAS, or a plain
  // "Other" username/password form) -- it does not redirect by itself. Follow the NetID link.
  const start = await followRedirects(
    `${INNOSOFT}/sso/login/login-start.php?id=${APP_ID}`,
    jars,
    "start",
  );
  const netIdLink = /href="(https:\/\/auth\.ucr\.edu\/cas\/login[^"]*)"/.exec(
    start.body,
  )?.[1];
  if (!netIdLink) {
    throw new SrcAuthError("Could not find UCR's sign-in link", "start");
  }

  // 2. The CAS login page.
  const casPage = await followRedirects(netIdLink, jars, "cas-page");
  const casUrl = casPage.url;
  if (!casUrl.includes("auth.ucr.edu")) {
    throw new SrcAuthError(
      "Did not reach UCR's sign-in page",
      "cas-page",
      `ended on ${new URL(casUrl).host} with HTTP ${casPage.res.status}`,
    );
  }
  const execution = scrapeHiddenField(casPage.body, "execution");
  if (!execution) {
    throw new SrcAuthError("UCR's sign-in page changed shape", "cas-page");
  }
  const casJar = jars.get("auth.ucr.edu")!;

  // 3. Submit the CAS login form.
  let casRes: Response;
  try {
    casRes = await fetch(casUrl, {
      method: "POST",
      redirect: "manual",
      headers: {
        Cookie: casJar.header(),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        username,
        password,
        execution,
        _eventId: "submit",
        geolocation: "",
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new SrcAuthError(
      "Could not reach UCR's sign-in page",
      "cas-submit",
      describeFetchError(new URL(casUrl).host, error),
    );
  }
  casJar.absorb(casRes);
  if (casRes.status !== 302) {
    // CAS re-shows the login page (with an error) on a wrong password, instead of redirecting.
    throw new SrcAuthError("UCR did not accept that sign-in", "cas-submit");
  }
  const ticketUrl = casRes.headers.get("location");
  if (!ticketUrl || !ticketUrl.includes("ticket=")) {
    // Most likely cause: UCR asked for Duo and there was nothing here to answer it.
    throw new SrcAuthError(
      "UCR asked for another sign-in step (Duo or similar)",
      "cas-submit",
    );
  }

  // 4. Hand the ticket to Innosoft Fusion.
  const innosoftJar = jars.get("innosoftfusiongo.com")!;
  const { body: ticketPage } = await get(ticketUrl, innosoftJar, "ticket");
  const handoff = scrapeFirstHiddenValue(ticketPage);

  // 5. Finish the sign-in. The field name below ("token") is a best guess -- see the file
  // comment. A 4xx/5xx here is the first thing to check against a fresh capture.
  const form = new FormData();
  if (handoff) form.set("token", handoff);
  let finishRes: Response;
  try {
    finishRes = await fetch(`${INNOSOFT}/sso/login/login-finish.php`, {
      method: "POST",
      headers: {
        Cookie: innosoftJar.header(),
        Referer: ticketUrl,
      },
      body: form,
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new SrcAuthError(
      "Could not reach the SRC system",
      "finish",
      describeFetchError("innosoftfusiongo.com", error),
    );
  }
  innosoftJar.absorb(finishRes);
  const fusionToken = finishRes.headers.get("Fusion-Token");
  if (!finishRes.ok || !fusionToken) {
    throw new SrcAuthError("The SRC system did not hand back a pass", "finish");
  }
  return fusionToken;
}

/** Fetches the current rotating barcode number using an already-signed-in Fusion-Token. */
export async function fetchBarcode(token: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${INNOSOFT}/sso/api/barcode.php?id=${APP_ID}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new SrcAuthError(
      "Could not reach the SRC system",
      "barcode",
      describeFetchError("innosoftfusiongo.com", error),
    );
  }
  if (res.status === 401 || res.status === 403) {
    throw new SrcAuthError("Pass expired", "barcode-expired");
  }
  if (!res.ok) {
    throw new SrcAuthError("The SRC system didn't answer", "barcode");
  }
  const json = (await res.json().catch(() => null)) as
    { AppBarcodeIdNumber?: string }[] | null;
  const raw = json?.[0]?.AppBarcodeIdNumber;
  if (!raw) throw new SrcAuthError("Barcode response changed shape", "barcode");
  return raw.replaceAll("&", ""); // the API wraps the number in & ... &
}
