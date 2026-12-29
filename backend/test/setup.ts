// Import this first in every test file that uses the database.
//
// It creates a brand-new database for the file, runs every migration on it, and drops it at the
// end. So tests never share data, and files can run at the same time. It only accepts a Postgres
// on this computer: these tests must never reach ttapp-dev or ttapp-prod.
import { randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { after, before } from "node:test";
import type { Role } from "@ttapp/shared";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const serverUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:5432/postgres";
const url = new URL(serverUrl);
if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
  throw new Error("TEST_DATABASE_URL must be a Postgres on this computer.");
}

const name = `ttapp_test_${randomBytes(6).toString("hex")}`;
const server = postgres(serverUrl, { max: 1, onnotice: () => {} });
await server.unsafe(`create database ${name}`);
url.pathname = `/${name}`;

// Set before the app is loaded, because the database client reads it once at startup. The
// settings for outside services are cleared so a test can never notify real people.
process.env.DATABASE_URL = url.toString();
for (const key of [
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "VAPID_PUBLIC_KEY",
  "VAPID_PRIVATE_KEY",
  "GOOGLE_SERVICE_ACCOUNT_JSON",
  "GOOGLE_OAUTH_REFRESH_TOKEN",
]) {
  delete process.env[key];
}
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
process.env.GOOGLE_REDIRECT_URI = "http://localhost/api/auth/google/callback";
process.env.CRON_SECRET = "test-cron-secret";

/** A direct line to this file's database, for arranging and checking data. */
export const sql = postgres(url.toString(), { max: 2, onnotice: () => {} });
await migrate(drizzle(sql), {
  migrationsFolder: path.join(import.meta.dirname, "../drizzle"),
});

// Loaded here, after DATABASE_URL is set. A test that needs a module which uses the database must
// get it from this file or with `await import(...)`: a plain import would run too early.
export const { app, apiRouters } = await import("../src/app.ts");
const { createSession } = await import("../src/common/sessions.ts");

const listener = app.listen(0, "127.0.0.1");
let base = "";
before(async () => {
  if (!listener.listening) {
    await new Promise((resolve) => listener.once("listening", resolve));
  }
  base = `http://127.0.0.1:${(listener.address() as AddressInfo).port}`;
});

after(async () => {
  listener.closeAllConnections();
  listener.close();
  await sql.end();
  // "with (force)" also closes the app's own connections to it.
  await server.unsafe(`drop database ${name} with (force)`);
  await server.end();
});

/** Calls the app over HTTP. `token` is a session token from signIn(). */
export async function call(
  method: string,
  route: string,
  options: { token?: string; cookie?: string; body?: unknown } = {},
) {
  const cookie =
    options.cookie ?? (options.token ? `session=${options.token}` : "");
  const res = await fetch(base + route, {
    method,
    redirect: "manual",
    headers: {
      ...(cookie && { cookie }),
      ...(options.body !== undefined && { "content-type": "application/json" }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { status: res.status, json, headers: res.headers };
}

let made = 0;

/** Adds a member with these extra roles and signs them in. */
export async function signIn(...roles: Role[]) {
  made += 1;
  const [member] = await sql<{ id: string; email: string }[]>`
    insert into members (email, name)
    values (${`person${made}@example.com`}, ${`Person ${made}`})
    returning id, email`;
  for (const role of roles) {
    await sql`
      insert into member_roles (member_id, role_id)
      select ${member.id}, id from roles where name = ${role}`;
  }
  const { token } = await createSession(member.id);
  return { ...member, token };
}
