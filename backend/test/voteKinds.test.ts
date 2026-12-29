// The bylaw math in shared/src/voteKinds.ts. If one of these fails, the app would announce a
// wrong result. Change an expected number only when the bylaws change.
import assert from "node:assert/strict";
import { test } from "node:test";
import { canPass, countedFor, decide, yesNeeded } from "@ttapp/shared";
import type { VoteKind } from "@ttapp/shared";

const needed: [VoteKind, number, number][] = [
  // kind, members counted, yeses needed
  ["majority", 10, 6],
  ["majority", 11, 6],
  ["discussion", 10, 6],
  ["discussion", 11, 7],
  ["midway", 10, 8],
  ["midway", 40, 30],
  ["overturn_midway", 40, 34],
  ["overturn_midway", 41, 35],
  ["final", 40, 36],
  ["final", 41, 37],
  ["overturn_final", 40, 37],
];

for (const [kind, counted, yes] of needed) {
  test(`${kind}: ${yes} of ${counted} passes and ${yes - 1} does not`, () => {
    assert.equal(yesNeeded(kind, counted), yes);
    assert.equal(decide(kind, yes, counted), "pass");
    assert.notEqual(decide(kind, yes - 1, counted), "pass");
  });
}

test("only a majority vote can tie, and only on an exact half", () => {
  assert.equal(decide("majority", 5, 10), "tie");
  assert.equal(decide("majority", 5, 11), "fail");
  assert.equal(decide("discussion", 5, 10), "fail");
});

test("abstainers lower the number a vote is measured against", () => {
  assert.equal(countedFor(10, 2), 8);
  assert.equal(decide("majority", 5, countedFor(10, 0)), "tie");
  assert.equal(decide("majority", 5, countedFor(10, 2)), "pass");
});

test("a vote with nobody counted fails", () => {
  assert.equal(decide("majority", 0, 0), "fail");
});

test("overturning a final cannot pass in a very small room", () => {
  assert.equal(canPass("overturn_final", 5), false);
  assert.equal(canPass("overturn_final", 20), true);
});
