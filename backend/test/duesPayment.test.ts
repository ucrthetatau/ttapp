// Where dues are paid. A wrong answer here sends real money to the wrong person, so this checks
// who can change it, what is accepted, and who gets to see it.
import { call, signIn, sql } from "./setup.ts";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { cashAppUrl } from "@ttapp/shared";
import { GoogleAuth } from "google-auth-library";

const URL_ = "/api/dashboard/payment";

beforeEach(async () => {
  await sql`delete from dues_payment`;
});

test("only officers and admins can see or change where dues go", async () => {
  const body = { cashtag: "treasurer" };
  for (const { token } of [
    await signIn(),
    await signIn("president"),
    await signIn("pnm"),
  ]) {
    assert.equal((await call("GET", URL_, { token })).status, 403);
    assert.equal((await call("PUT", URL_, { token, body })).status, 403);
    assert.equal((await call("DELETE", URL_, { token })).status, 403);
  }
  for (const { token } of [await signIn("officer"), await signIn("admin")]) {
    assert.equal((await call("PUT", URL_, { token, body })).status, 204);
  }
});

test("a change replaces the old one and records who made it", async () => {
  const [first, second] = [await signIn("officer"), await signIn("officer")];
  assert.deepEqual((await call("GET", URL_, first)).json, { payment: null });

  const old = { cashtag: "$old-one" };
  await call("PUT", URL_, { token: first.token, body: old });
  const before = (await call("GET", URL_, first)).json.payment;
  assert.equal(before.cashtag, "old-one", "the $ is not stored");

  const next = { cashtag: "newone" };
  await call("PUT", URL_, { token: second.token, body: next });
  const after = (await call("GET", URL_, first)).json.payment;
  assert.equal(after.cashtag, "newone");
  const [{ name }] =
    await sql`select name from members where id = ${second.id}`;
  assert.equal(after.updatedBy, name);
  assert.ok(Date.parse(after.updatedAt) >= Date.parse(before.updatedAt));

  assert.equal((await call("DELETE", URL_, first)).status, 204);
  assert.deepEqual((await call("GET", URL_, first)).json, { payment: null });
});

test("something that is not a $cashtag is refused", async () => {
  const { token } = await signIn("officer");
  for (const cashtag of [
    "",
    "$",
    "$$two",
    "12345",
    "has space",
    "a/50",
    "x?y",
    "https://cash.app/$x",
    "a".repeat(21),
  ]) {
    const body = { cashtag };
    const res = await call("PUT", URL_, { token, body });
    assert.equal(res.status, 400, `accepted "${cashtag}"`);
  }
});

test("the link keeps its $ and writes cents in full", () => {
  assert.equal(cashAppUrl("abc"), "https://cash.app/$abc");
  assert.equal(cashAppUrl("abc", 85), "https://cash.app/$abc/85");
  assert.equal(cashAppUrl("abc", 62.5), "https://cash.app/$abc/62.50");
});

test("only a member who owes money is told where to pay", async (t) => {
  // A made-up Google: a pretend key, and answers from here instead of the network.
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    client_email: "reader@example.com",
    private_key: "pretend",
  });
  t.mock.method(GoogleAuth.prototype, "getAccessToken", async () => "pretend");
  const [owes, paid, officer] = [
    await signIn(),
    await signIn(),
    await signIn("officer"),
  ];
  const nameOf = async (id: string) =>
    (await sql`select name from members where id = ${id}`)[0].name as string;
  const rows = [
    ["MEMBERS", "STATUS", "AMOUNT CHARGED", "AMOUNT PAID"],
    [await nameOf(owes.id), "Partial", "$100", "$37.50"],
    [await nameOf(paid.id), "Paid", "$100", "$100"],
  ];
  const columns = {
    person: "MEMBERS",
    status: "STATUS",
    charged: "AMOUNT CHARGED",
    paid: "AMOUNT PAID",
  };
  await sql`
    insert into dashboard_sources (kind, label, google_id, tab_gid, columns)
    values ('dues', 'Dues', 'sheet', 0, ${JSON.stringify(columns)}::jsonb)`;

  const realFetch = globalThis.fetch;
  t.mock.method(
    globalThis,
    "fetch",
    (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.startsWith("http://127.0.0.1")) return realFetch(input, init);
      const answer = url.includes("/values/")
        ? { values: rows }
        : { sheets: [{ properties: { sheetId: 0, title: "Dues" } }] };
      return Promise.resolve(Response.json(answer));
    },
  );

  const dues = async (token: string) =>
    (await call("GET", "/api/dashboard/me/dues", { token })).json;

  const notSet = await dues(owes.token);
  assert.equal(notSet.stillToPay, 62.5, JSON.stringify(notSet));
  assert.equal(notSet.payment, null);

  await call("PUT", URL_, {
    token: officer.token,
    body: { cashtag: "treasurer" },
  });
  assert.deepEqual((await dues(owes.token)).payment, {
    cashtag: "treasurer",
  });
  const settled = await dues(paid.token);
  assert.equal(settled.stillToPay, 0);
  assert.equal(settled.payment, null);
});
