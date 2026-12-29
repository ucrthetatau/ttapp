// Who gets in, and when a session stops working.
import { call, signIn, sql } from "./setup.ts";
import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { getGoogleClient } from "../src/features/auth/google.ts";

afterEach(() => mock.restoreAll());

/** Pretends Google confirmed this person, then comes back to the app the way a browser does. */
async function comeBackFromGoogle(
  email: string,
  { verified = true, state = "same" } = {},
) {
  const google = getGoogleClient();
  mock.method(google, "getToken", async () => ({ tokens: { id_token: "x" } }));
  mock.method(google, "verifyIdToken", async () => ({
    getPayload: () => ({ email, email_verified: verified, name: "Test Name" }),
  }));
  return call("GET", `/api/auth/google/callback?code=abc&state=${state}`, {
    cookie: "oauth_state=same",
  });
}

const landedOn = (res: { headers: Headers }) => res.headers.get("location");
const sessionCookie = (res: { headers: Headers }) =>
  res.headers.getSetCookie().find((c) => /^session=[^;]/.test(c));

test("a member gets a session, whatever capitals Google sends", async () => {
  await sql`insert into members (email) values ('brother@example.com')`;
  const res = await comeBackFromGoogle("Brother@Example.com");
  assert.equal(landedOn(res), "/");
  const cookie = sessionCookie(res);
  assert.ok(cookie);
  assert.match(cookie, /HttpOnly/);

  const me = await call("GET", "/api/auth/me", {
    cookie: cookie.split(";")[0],
  });
  assert.equal(me.status, 200);
  assert.equal(me.json.email, "brother@example.com");
  assert.deepEqual(me.json.roles, ["member"]);
});

test("someone not on the list is refused", async () => {
  const res = await comeBackFromGoogle("stranger@example.com");
  assert.match(landedOn(res) ?? "", /^\/sign-in\?error=not_member/);
  assert.equal(sessionCookie(res), undefined);
});

test("a removed member is refused", async () => {
  await sql`
    insert into members (email, removed_at) values ('gone@example.com', now())`;
  const res = await comeBackFromGoogle("gone@example.com");
  assert.match(landedOn(res) ?? "", /error=not_member/);
  assert.equal(sessionCookie(res), undefined);
});

test("an address Google has not verified is refused", async () => {
  await sql`insert into members (email) values ('unproven@example.com')`;
  mock.method(console, "error", () => {}); // the refusal is logged
  const res = await comeBackFromGoogle("unproven@example.com", {
    verified: false,
  });
  assert.equal(landedOn(res), "/sign-in?error=failed");
  assert.equal(sessionCookie(res), undefined);
});

test("a sign-in this browser did not start is refused", async () => {
  await sql`insert into members (email) values ('victim@example.com')`;
  const res = await comeBackFromGoogle("victim@example.com", {
    state: "different",
  });
  assert.equal(landedOn(res), "/sign-in?error=failed");
  assert.equal(sessionCookie(res), undefined);
});

test("made-up, expired and signed-out sessions stop working", async () => {
  assert.equal(
    (await call("GET", "/api/auth/me", { token: "made-up" })).status,
    401,
  );

  const expired = await signIn();
  await sql`
    update sessions
    set created_at = now() - interval '31 days',
        expires_at = now() - interval '1 second'
    where member_id = ${expired.id}`;
  assert.equal((await call("GET", "/api/auth/me", expired)).status, 401);

  const leaving = await signIn();
  assert.equal((await call("GET", "/api/auth/me", leaving)).status, 200);
  assert.equal((await call("POST", "/api/auth/logout", leaving)).status, 204);
  assert.equal((await call("GET", "/api/auth/me", leaving)).status, 401);
});

test("removing a member signs them out at once", async () => {
  const officer = await signIn("officer");
  const member = await signIn();
  const res = await call("DELETE", `/api/members/${member.id}`, officer);
  assert.ok(res.status < 300, `removal answered ${res.status}`);
  assert.equal((await call("GET", "/api/auth/me", member)).status, 401);
});

test("only a hash of the session token is stored", async () => {
  const { id, token } = await signIn();
  const [row] = await sql`
    select token_hash from sessions where member_id = ${id}`;
  assert.notEqual(row.token_hash, token);
});
