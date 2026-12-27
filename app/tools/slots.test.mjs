// node --test tools/slots.test.mjs   (Node 24 runs the .ts directly)
import assert from "node:assert/strict";
import { test } from "node:test";

import { canStart, includeAnywhere, placePin, stillPinned, tooAlike, unshown } from "../src/slots.ts";

const pins = [{ uri: "a", slot: 1 }, { uri: "killa", slot: 3 }, { uri: "b", slot: 7 }];

test("a free slot is taken exactly", () => {
  const r = placePin(pins, "killa", 13, 1);
  assert.equal(r.slot, 13);
  assert.equal(r.exact, true);
  assert.deepEqual(r.pins.map((p) => [p.uri, p.slot]), [["a", 1], ["b", 7], ["killa", 13]]);
});

test("a slot next to another pin goes to the nearest one that works", () => {
  // 8 sits right after b (7): 9 is the nearest free slot (6 also borders 7)
  const r = placePin(pins, "killa", 8, 1);
  assert.equal(r.slot, 9);
  assert.equal(r.exact, false);
});

test("a slot taken by another pin is not shared", () => {
  assert.notEqual(placePin(pins, "killa", 7, 1).slot, 7);
});

test("never into a slot that has already played", () => {
  const r = placePin(pins, "killa", 2, 5);
  assert.ok(r.slot >= 5);
  assert.equal(r.exact, false);
});

test("its own old slot doesn't block it", () => {
  assert.equal(placePin(pins, "killa", 4, 1).slot, 4); // 3 was its own
});

test("rubbish input changes nothing", () => {
  assert.equal(placePin(pins, "killa", Number.NaN, 1).slot, 3);
  assert.equal(placePin(pins, "killa", 0, 1).slot, 3);
});

test("included songs share one stretch of slots, wide enough for all of them", () => {
  let l = [];
  for (let i = 0; i < 4; i++) l = includeAnywhere(l, `s${i}`, 1);
  assert.deepEqual(l.map((x) => [x.from, x.to]), Array(4).fill([1, 8]));
  for (let i = 4; i < 12; i++) l = includeAnywhere(l, `s${i}`, 1);
  assert.deepEqual(l.map((x) => [x.from, x.to]), Array(12).fill([1, 24])); // the ninth song used to have no room
  assert.equal(includeAnywhere(l, "s3", 1), l);
});

test("a range you typed stays as typed", () => {
  let l = includeAnywhere([], "typed", 1).map((x) => ({ ...x, from: 3, to: 5 }));
  for (let i = 0; i < 6; i++) l = includeAnywhere(l, `s${i}`, 1);
  assert.deepEqual([l[0].from, l[0].to], [3, 5]);
  assert.deepEqual([l[1].from, l[1].to], [1, 14]);
});

test("Reroll all draws again when most slots kept their song", () => {
  const plan = (ids, pinned = []) => [...ids].map((trackId, i) => ({ slot: i + 1, trackId, pinned: pinned.includes(i + 1) }));
  assert.equal(tooAlike(plan("abcdefgh"), plan("abcdegfh")), true); // two swapped: what the owner's plan did
  assert.equal(tooAlike(plan("abcdefgh"), plan("badcefgh")), false);
  assert.equal(tooAlike(plan("abcd", [1, 3]), plan("axcd", [1, 3])), false); // pins can't move, so they don't count
  assert.equal(tooAlike(plan("ab", [1, 2]), plan("ab", [1, 2])), false); // nothing could change
});

test("Re-plan stays on during a ride: after a refused plan, and once the last song is unpinned", () => {
  assert.equal(canStart({ playing: true, error: "Slot 3 is taken", asked: 2 }), true);
  assert.equal(canStart({ playing: true, error: null, asked: 0 }), true);
});

test("Start needs a plan that works", () => {
  assert.equal(canStart({ playing: false, error: null, asked: 1 }), true);
  assert.equal(canStart({ playing: false, error: null, asked: 0 }), false);
  assert.equal(canStart({ playing: false, error: "Slot 3 is taken", asked: 1 }), false);
});

test("a pin the plan doesn't show is listed, so a refused one can be taken off", () => {
  const ids = { a: "1", b: "2", c: "3" };
  const rows = [{ slot: 1, trackId: "1", pinned: true }, { slot: 2, trackId: "9", pinned: false }, { slot: 3, trackId: "2", pinned: true }];
  const mine = [{ uri: "a", slot: 1 }, { uri: "b", slot: 3 }, { uri: "c", slot: 5 }];
  assert.deepEqual(unshown(mine, rows, (u) => ids[u], 0).map((p) => p.uri), ["c"]);
  assert.deepEqual(unshown(mine, [], (u) => ids[u], 0).map((p) => p.uri), ["a", "b", "c"]); // refused from the start
  assert.deepEqual(unshown([{ uri: "b", slot: 4 }], rows, (u) => ids[u], 0).map((p) => p.slot), [4]); // moved
  assert.deepEqual(unshown(mine, [], (u) => ids[u], 3).map((p) => p.uri), ["c"]); // slots already played don't count
});

test("a song unpinned during a ride no longer counts as pinned while its row waits for Re-plan", () => {
  const ids = { a: "1", a2: "1", b: "2" };
  const idOf = (u) => ids[u];
  assert.equal(stillPinned([{ uri: "a", slot: 3 }], { slot: 3, trackId: "1", pinned: true }, idOf), true);
  assert.equal(stillPinned([], { slot: 3, trackId: "1", pinned: true }, idOf), false); // taken off
  assert.equal(stillPinned([{ uri: "a", slot: 5 }], { slot: 3, trackId: "1", pinned: true }, idOf), true); // moved: still pinned
  assert.equal(stillPinned([{ uri: "a2", slot: 3 }], { slot: 3, trackId: "1", pinned: true }, idOf), true); // another copy
  assert.equal(stillPinned([{ uri: "b", slot: 3 }], { slot: 3, trackId: "2", pinned: false }, idOf), false); // a bridge
});
