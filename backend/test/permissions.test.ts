// Who can do what. The route tests walk every route in the app, so a new route that forgets
// its login or permission check fails here without anyone writing a test for it.
import { apiRouters, call, signIn, sql } from "./setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Role } from "@ttapp/shared";
import {
  assertVotePrivacy,
  can,
  rolePermissions,
} from "../src/common/permissions.ts";

const ID = "00000000-0000-4000-8000-000000000000";

type Layer = { route?: { path: string; methods: Record<string, boolean> } };
const routes = Object.entries(apiRouters).flatMap(([prefix, router]) =>
  (router.stack as unknown as Layer[]).flatMap(({ route }) =>
    route
      ? Object.keys(route.methods).map((method) => ({
          name: `${method.toUpperCase()} ${prefix}${route.path === "/" ? "" : route.path}`,
          method: method.toUpperCase(),
          url: (prefix + route.path).replace(/:\w+/g, ID),
        }))
      : [],
  ),
);

// Routes that work without a member's login. Add one only on purpose.
const PUBLIC = [
  "GET /api/health",
  "GET /api/auth/google",
  "GET /api/auth/google/callback",
  "POST /api/auth/logout",
];
// These use the scheduler's password instead (CRON_SECRET), and also answer 401 without it.

// Everything a Potential New Member may call. Add one only on purpose.
const PNM_ALLOWED = [
  "GET /api/auth/me",
  "GET /api/dashboard/events",
  "GET /api/featured",
  "GET /api/featured/:id/image",
  "DELETE /api/featured/:id", // open to viewers; the route itself checks whose item it is
  "GET /api/gym/busy",
  "GET /api/study-rooms",
  "GET /api/push/public-key",
  "POST /api/push/subscribe",
  "POST /api/push/unsubscribe",
];

// These check permission inside the route, after finding the announcement, so they get their own
// test below with a real one.
const CHECKED_INSIDE = ["PATCH /api/posts/:id", "DELETE /api/posts/:id"];

test("the route list is complete enough to trust", () => {
  assert.ok(routes.length > 50, `only found ${routes.length} routes`);
  const names = routes.map((r) => r.name);
  for (const name of [...PUBLIC, ...PNM_ALLOWED, ...CHECKED_INSIDE]) {
    assert.ok(names.includes(name), `${name} no longer exists`);
  }
});

test("every route refuses someone who is not signed in", async () => {
  for (const route of routes.filter((r) => !PUBLIC.includes(r.name))) {
    const res = await call(route.method, route.url);
    assert.equal(res.status, 401, route.name);
  }
});

test("a Potential New Member is refused everywhere except the short list", async () => {
  const pnm = await signIn("pnm");
  const closed = routes.filter(
    (r) =>
      ![...PUBLIC, ...PNM_ALLOWED, ...CHECKED_INSIDE].includes(r.name) &&
      !r.name.includes("/api/jobs/"),
  );
  for (const route of closed) {
    const res = await call(route.method, route.url, { token: pnm.token });
    assert.equal(res.status, 403, route.name);
  }
});

test("only the author edits an announcement; only they and officers delete it", async () => {
  const [author, other, pnm, officer] = await Promise.all([
    signIn(),
    signIn(),
    signIn("pnm"),
    signIn("officer"),
  ]);
  const [post] = await sql`
    insert into posts (author_id, title, body, has_rsvp)
    values (${author.id}, 'Title', 'Words', false) returning id`;
  const url = `/api/posts/${post.id}`;
  const body = { title: "Changed", body: "Words" };
  for (const { token } of [other, pnm, officer]) {
    assert.equal((await call("PATCH", url, { token, body })).status, 403);
  }
  for (const { token } of [other, pnm]) {
    assert.equal((await call("DELETE", url, { token })).status, 403);
  }
  assert.equal(
    (await call("PATCH", url, { token: author.token, body })).status,
    200,
  );
  assert.equal(
    (await call("DELETE", url, { token: officer.token })).status,
    204,
  );
});

test("a plain member cannot manage members, roles, votes or the dashboard", async () => {
  const { token } = await signIn();
  for (const [method, url] of [
    ["GET", "/api/members"],
    ["POST", "/api/members"],
    ["DELETE", `/api/members/${ID}`],
    ["PUT", `/api/members/${ID}/roles/admin`],
    ["POST", "/api/votes"],
    ["POST", `/api/votes/${ID}/close`],
    ["GET", `/api/votes/${ID}/details`],
    ["DELETE", `/api/votes/${ID}`],
    ["GET", "/api/dashboard/sources"],
  ]) {
    assert.equal((await call(method, url, { token })).status, 403, url);
  }
});

test("only the president role sees individual votes, not even admin", () => {
  assertVotePrivacy();
  const allowed = (Object.keys(rolePermissions) as Role[]).filter((role) =>
    can([role], "votes.viewDetails"),
  );
  assert.deepEqual(allowed, ["president"]);
});

test("only admin can grant roles", () => {
  const allowed = (Object.keys(rolePermissions) as Role[]).filter((role) =>
    can([role], "roles.grant"),
  );
  assert.deepEqual(allowed, ["admin"]);
});

test("a leftover officer role does nothing for a Potential New Member", async () => {
  const { token } = await signIn("pnm", "officer");
  assert.equal((await call("GET", "/api/members", { token })).status, 403);
});
