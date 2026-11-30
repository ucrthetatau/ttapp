// What a push notification carries, in one place so the backend (which sends it) and the
// service worker (which shows it) can never disagree.

/** The message the backend sends to a device. Small on purpose: push messages are capped at about 4 KB. */
export type PushPayload = {
  title: string;
  body: string;
  /** The page to open when the notification is tapped, for example "/votes". */
  url: string;
  /** Notifications with the same tag replace each other instead of piling up. */
  tag: string;
  /**
   * Show the notification even when the app is open and on screen. Normally the service worker
   * skips it then, because the open page has already updated itself. But on an installed iPhone
   * app, a push that shows nothing counts against the subscription, and enough of them make
   * iOS cancel it. So a push that must never be missed (a vote opening) sets this.
   */
  alwaysShow?: boolean;
};

/** Response from GET /api/push/public-key: the key a browser needs to subscribe. */
export type PushPublicKeyResponse = {
  publicKey: string;
};
