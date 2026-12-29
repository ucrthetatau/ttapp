// A vote from opening to result, through the real routes and database.
import { call, signIn, sql } from "./setup.ts";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const regent = await signIn("president");
const brothers = await Promise.all(Array.from({ length: 6 }, () => signIn()));

beforeEach(async () => {
  await sql`delete from votes`;
  await sql`delete from meeting_headcount`;
});

async function openVote({
  kind = "majority",
  present = 6,
  abstainCount = 0,
} = {}): Promise<string> {
  const set = await call("PUT", "/api/votes/headcount", {
    ...regent,
    body: { presentCount: present },
  });
  assert.equal(set.status, 200);
  const res = await call("POST", "/api/votes", {
    ...regent,
    body: { title: "Test vote", kind, abstainCount },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return res.json.id;
}

const answer = (who: { token: string }, yes: boolean) =>
  call("PUT", "/api/votes/current/answer", { ...who, body: { answer: yes } });

const close = (id: string, tiebreak?: "yes" | "no") =>
  call("POST", `/api/votes/${id}/close`, {
    ...regent,
    body: tiebreak ? { tiebreak } : {},
  });

async function answerYes(howMany: number) {
  for (const brother of brothers.slice(0, howMany)) {
    assert.equal((await answer(brother, true)).status, 204);
  }
}

test("closing early counts everyone who has not answered as no", async () => {
  const id = await openVote();
  await answerYes(2);
  assert.deepEqual((await close(id)).json, { result: "fail" });
});

test("more than half of those present passes", async () => {
  const id = await openVote();
  await answerYes(4);
  assert.deepEqual((await close(id)).json, { result: "pass" });
});

test("abstainers are left out of the count", async () => {
  const id = await openVote({ abstainCount: 1 });
  await answerYes(3);
  assert.deepEqual((await close(id)).json, { result: "pass" });
});

test("a tie waits for the Regent, who decides it", async () => {
  const id = await openVote();
  await answerYes(3);
  const tied = await close(id);
  assert.equal(tied.status, 409);
  assert.equal(tied.json.tie, true);
  assert.deepEqual((await close(id, "yes")).json, { result: "pass" });
  const [row] = await sql`select tiebreak from votes where id = ${id}`;
  assert.equal(row.tiebreak, true);
});

test("the Regent cannot tiebreak a vote that is not tied", async () => {
  const id = await openVote();
  await answerYes(2);
  assert.equal((await close(id, "yes")).status, 409);
});

test("changing an answer replaces it instead of adding a second", async () => {
  const id = await openVote();
  await answerYes(1);
  await answer(brothers[0], false);
  const rows = await sql`
    select answer from vote_responses where vote_id = ${id}`;
  assert.deepEqual(
    rows.map((r) => r.answer),
    [false],
  );
});

test("a vote cannot close with more answers than people counted", async () => {
  const id = await openVote({ present: 2 });
  await answerYes(3);
  assert.equal((await close(id)).status, 409);
});

test("the Regent, ineligible members and Potential New Members cannot answer", async () => {
  await openVote();
  const ineligible = await signIn();
  await sql`update members set can_vote = false where id = ${ineligible.id}`;
  const pnm = await signIn("pnm");
  for (const person of [regent, ineligible, pnm]) {
    assert.equal((await answer(person, true)).status, 403);
  }
  // Leave the member count as it was, so tests do not depend on their order.
  await sql`update members set removed_at = now()
            where id in (${ineligible.id}, ${pnm.id})`;
});

test("only one vote can be open, and none without a headcount", async () => {
  const body = { title: "Another", kind: "final" };
  assert.equal(
    (await call("POST", "/api/votes", { ...regent, body })).status,
    409,
  );
  await openVote();
  const second = await call("POST", "/api/votes", { ...regent, body });
  assert.equal(second.json.error, "A vote is already open");
});

test("a closed vote takes no more answers and cannot close twice", async () => {
  const id = await openVote();
  assert.equal((await close(id)).status, 200);
  assert.equal((await answer(brothers[0], true)).status, 409);
  assert.equal((await close(id)).status, 409);
});

test("members never see the yes/no split, and details wait for the close", async () => {
  const id = await openVote();
  await answerYes(2);
  const details = `/api/votes/${id}/details`;
  assert.equal((await call("GET", details, regent)).status, 409);

  const current = await call("GET", "/api/votes/current", brothers[5]);
  assert.equal(current.json.answered, 2);
  assert.ok(!("yes" in current.json) && !("no" in current.json));

  await close(id);
  const past = await call("GET", "/api/votes", brothers[5]);
  const [vote] = past.json.sessions[0].votes;
  assert.ok(!("yes" in vote) && !("answers" in vote));

  assert.equal((await call("GET", details, regent)).json.yes, 2);
  const admin = await signIn("admin");
  assert.equal((await call("GET", details, admin)).status, 403);
  await sql`update members set removed_at = now() where id = ${admin.id}`;
});
