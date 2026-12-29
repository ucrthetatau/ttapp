// The parts of the backup that need no database or Google account: what gets deleted, and what
// is sent to Google. (Each real backup proves its own dump by restoring it.)
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, mock, test } from "node:test";
import { prove, store, tooOld } from "./backup.mjs";

const NOW = new Date("2027-06-01T10:00:00Z");
const daysOld = (days, id = `d${days}`) => ({
  id,
  name: `ttapp-prod-${days}`,
  createdTime: new Date(NOW.getTime() - days * 86_400_000).toISOString(),
});

afterEach(() => mock.restoreAll());

test("only copies older than 90 days are deleted", () => {
  const files = [0, 7, 14, 21, 89, 91, 200].map((d) => daysOld(d));
  assert.deepEqual(
    tooOld(files, NOW.getTime()).map((f) => f.id),
    ["d91", "d200"],
  );
});

test("the four newest are kept however old they are", () => {
  const files = [100, 200, 300, 400, 500].map((d) => daysOld(d));
  assert.deepEqual(
    tooOld(files, NOW.getTime()).map((f) => f.id),
    ["d500"],
  );
});

test("the practice restore refuses any database that is not on this computer", () => {
  assert.throws(
    () => prove("x", "postgresql://u:p@db.example.com/postgres"),
    /only runs on this computer/,
  );
});

/** A pretend Google Drive. Records every call and answers with the given saved size. */
function fakeDrive(savedSize) {
  Object.assign(process.env, {
    GOOGLE_OAUTH_CLIENT_ID: "id",
    GOOGLE_OAUTH_CLIENT_SECRET: "secret",
    BACKUP_DRIVE_REFRESH_TOKEN: "refresh",
  });
  const calls = [];
  const reply = (body, headers) =>
    new Response(JSON.stringify(body), { headers });
  mock.method(globalThis, "fetch", async (url, { method = "GET" } = {}) => {
    calls.push(`${method} ${new URL(url).pathname}`);
    if (url.includes("oauth2")) return reply({ access_token: "t" });
    if (url.includes("uploadType"))
      return reply({}, { location: "https://upload.example/session?x=1" });
    // Like the real one: the answer to an upload has no size in it.
    if (method === "PUT") return reply({ id: "new", name: "x" });
    if (new URL(url).pathname.endsWith("/files/new"))
      return reply({ size: String(savedSize) });
    if (method === "DELETE") return new Response(null, { status: 204 });
    if (decodeURIComponent(url).includes("mimeType"))
      return reply({ files: [{ id: "folder" }] });
    return reply({
      files: [
        ...[0, 7, 14, 21, 120].map((d) => daysOld(d)),
        { ...daysOld(400, "other"), name: "something else" },
      ],
    });
  });
  return calls;
}

async function storeSample() {
  const folder = mkdtempSync(path.join(tmpdir(), "ttapp-backup-test-"));
  const file = path.join(folder, "x.gpg");
  writeFileSync(file, "12345");
  try {
    return await store(file, NOW);
  } finally {
    rmSync(folder, { recursive: true });
  }
}

test("uploads, then deletes only its own old backups", async () => {
  const calls = fakeDrive(5);
  assert.equal(await storeSample(), "ttapp-prod-2027-06-01T10-00.dump.gpg");
  assert.deepEqual(
    calls.filter((c) => c.startsWith("DELETE")),
    ["DELETE /drive/v3/files/d120"],
  );
});

test("an incomplete upload fails and deletes nothing", async () => {
  const calls = fakeDrive(4);
  await assert.rejects(storeSample(), /different size/);
  assert.ok(!calls.some((c) => c.startsWith("DELETE")));
});
