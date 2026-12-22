// node --test tools/reading.test.mjs   (Node 24 runs the .ts directly)
import assert from "node:assert/strict";
import { test } from "node:test";

import { leftToRead, readOne } from "../src/reading.ts";

const a = (queue, current) => ({ queue, current, progress: 0, unreadable: {} });

test("songs left to read are the queue and the one being read", () => {
  assert.equal(leftToRead(a(["x.mp3", "y.mp3"], "w.mp3")), 3);
  assert.equal(leftToRead(a([], null)), 0);
  assert.equal(leftToRead(undefined), 0);
});

test("a song finishing on the phone means the library has to be fetched again", () => {
  assert.equal(readOne(3, a(["y.mp3"], "x.mp3")), true);
  assert.equal(readOne(1, a([], null)), true); // the last one
});

test("nothing finished: no fetch", () => {
  assert.equal(readOne(2, a(["y.mp3"], "x.mp3")), false);
  assert.equal(readOne(0, a([], null)), false);
  assert.equal(readOne(1, a(["y.mp3"], "x.mp3")), false); // a new download joined the queue
  assert.equal(readOne(2, undefined), false); // no state yet says nothing
});
