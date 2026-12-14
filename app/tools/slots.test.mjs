// node --test tools/slots.test.mjs   (Node 24 runs the .ts directly)
import assert from "node:assert/strict";
import { test } from "node:test";

import { placePin } from "../src/slots.ts";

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
