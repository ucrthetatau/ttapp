// Backs up the live database: dump, prove the dump restores, encrypt, upload to the chapter's
// Google Drive, then delete old copies. .github/workflows/backup.yml runs it; the steps for
// getting data back are in docs/undo-a-release.md.
//
// It uses only Node, so there is nothing to install. It needs pg_dump, pg_restore, psql and gpg.
// Any failure stops it with a non-zero exit, so the workflow goes red and nothing is deleted.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const FOLDER = "Theta Tau Hub backups (do not share)";
const PREFIX = "ttapp-prod-";
const KEEP_DAYS = 90;
const KEEP_AT_LEAST = 4; // however old they are, so a long outage never leaves nothing

const DRIVE = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";

function env(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting: ${name}`);
  return value;
}

// Errors name the program only: its arguments can hold a database password.
function run(program, args, options = {}) {
  try {
    return execFileSync(program, args, {
      stdio: ["pipe", "pipe", "inherit"],
      ...options,
    });
  } catch {
    throw new Error(`${program} failed (its message is above)`);
  }
}

/** Dumps the app's tables. Login sessions are left out: they are useless in a backup. */
export function dump(url, file) {
  run("pg_dump", [
    "--dbname",
    url,
    "--format=custom",
    "--no-owner",
    "--no-privileges",
    "--schema=public",
    "--schema=drizzle",
    "--exclude-table-data=public.sessions",
    "--file",
    file,
  ]);
}

/** Restores the dump into a throwaway database and checks the members are really there. */
export function prove(file, throwawayUrl) {
  if (!["127.0.0.1", "localhost"].includes(new URL(throwawayUrl).hostname)) {
    throw new Error("The practice restore only runs on this computer");
  }
  const psql = (sql) =>
    run("psql", [throwawayUrl, "-v", "ON_ERROR_STOP=1", "-Atqc", sql])
      .toString()
      .trim();
  psql(
    "drop schema if exists public cascade; drop schema if exists drizzle cascade",
  );
  run("pg_restore", [
    "--dbname",
    throwawayUrl,
    "--no-owner",
    "--no-privileges",
    "--exit-on-error",
    file,
  ]);
  const members = Number(psql("select count(*) from public.members"));
  const migrations = Number(
    psql("select count(*) from drizzle.__drizzle_migrations"),
  );
  if (!(members > 0 && migrations > 0)) {
    throw new Error("The backup restored, but it has no members in it");
  }
}

/** Locks the file with the passphrase. The passphrase goes in on stdin, never as an argument. */
export function encrypt(file, passphrase) {
  const out = `${file}.gpg`;
  run(
    "gpg",
    [
      "--batch",
      "--yes",
      "--quiet",
      "--pinentry-mode=loopback",
      "--passphrase-fd=0",
      "--symmetric",
      "--cipher-algo=AES256",
      "--output",
      out,
      file,
    ],
    { input: `${passphrase}\n` },
  );
  return out;
}

async function google(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    throw new Error(`Google answered ${res.status} (${new URL(url).pathname})`);
  }
  return res;
}

async function accessToken() {
  const res = await google("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: env("GOOGLE_OAUTH_CLIENT_ID"),
      client_secret: env("GOOGLE_OAUTH_CLIENT_SECRET"),
      refresh_token: env("BACKUP_DRIVE_REFRESH_TOKEN"),
    }),
  });
  return (await res.json()).access_token;
}

/** Which backups to delete, given every backup newest first. */
export function tooOld(files, now = Date.now()) {
  const cutoff = now - KEEP_DAYS * 24 * 60 * 60 * 1000;
  return files
    .slice(KEEP_AT_LEAST)
    .filter((file) => new Date(file.createdTime).getTime() < cutoff);
}

/** Uploads one file and removes backups that are too old. Returns the new file's name. */
export async function store(file, now = new Date()) {
  const headers = { Authorization: `Bearer ${await accessToken()}` };
  const json = { ...headers, "Content-Type": "application/json" };
  const list = async (q, extra = "") => {
    const url = `${DRIVE}/files?q=${encodeURIComponent(q)}&pageSize=1000&fields=files(id,name,createdTime)${extra}`;
    return (await (await google(url, { headers })).json()).files;
  };

  // The permission this uses (drive.file) only sees files this script made, so it can neither
  // read nor delete anything else in the chapter's Drive.
  let [folder] = await list(
    `name = '${FOLDER}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  folder ??= await (
    await google(`${DRIVE}/files`, {
      method: "POST",
      headers: json,
      body: JSON.stringify({
        name: FOLDER,
        mimeType: "application/vnd.google-apps.folder",
      }),
    })
  ).json();

  const stamp = now.toISOString().slice(0, 16).replace(":", "-");
  const name = `${PREFIX}${stamp}.dump.gpg`;
  const bytes = readFileSync(file);
  const started = await google(`${UPLOAD}/files?uploadType=resumable`, {
    method: "POST",
    headers: json,
    body: JSON.stringify({ name, parents: [folder.id] }),
  });
  const { id } = await (
    await google(started.headers.get("location"), {
      method: "PUT",
      headers,
      body: bytes,
    })
  ).json();
  // Google's answer to an upload leaves the size out, so ask for it.
  const saved = await (
    await google(`${DRIVE}/files/${id}?fields=size`, { headers })
  ).json();
  if (Number(saved.size) !== bytes.length) {
    throw new Error(
      `Google saved a different size than was sent (${saved.size}, not ${bytes.length})`,
    );
  }

  const backups = (
    await list(
      `'${folder.id}' in parents and trashed = false`,
      "&orderBy=createdTime desc",
    )
  ).filter((f) => f.name.startsWith(PREFIX));
  for (const old of tooOld(backups, now.getTime())) {
    await google(`${DRIVE}/files/${old.id}`, { method: "DELETE", headers });
    console.log(`Deleted old backup ${old.name}`);
  }
  return name;
}

async function main() {
  const passphrase = env("BACKUP_PASSPHRASE");
  if (passphrase.length < 20) {
    throw new Error("BACKUP_PASSPHRASE must be at least 20 characters");
  }
  const folder = mkdtempSync(path.join(tmpdir(), "ttapp-backup-"));
  try {
    const file = path.join(folder, "backup.dump");
    dump(env("BACKUP_DATABASE_URL"), file);
    prove(file, env("THROWAWAY_DATABASE_URL"));
    console.log("The backup restores correctly.");
    console.log(`Saved ${await store(encrypt(file, passphrase))}`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`Backup FAILED: ${error.message}`);
    process.exit(1);
  });
}
