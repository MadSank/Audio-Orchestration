// node --test tools/songclock.test.mjs   (Node 24 runs the .ts directly)
import assert from "node:assert/strict";
import { test } from "node:test";

import { positionAt, reported } from "../src/songclock.ts";

test("between reports the position runs on with the clock", () => {
  const c = reported(null, 5000, true, 100);
  assert.equal(positionAt(c, 700), 5600);
  assert.equal(reported(c, 5000, true, 700), c); // the same report again changes nothing
  assert.equal(positionAt(reported(c, 6000, true, 1100), 1200), 6100);
});

test("time spent paused never counts, so Play goes on from the same lyric", () => {
  let c = reported(null, 5000, true, 0);
  c = reported(c, 5400, false, 400);
  assert.equal(positionAt(c, 60_000), 5400);
  c = reported(c, 5400, true, 60_000);
  assert.equal(positionAt(c, 60_100), 5500);
});
