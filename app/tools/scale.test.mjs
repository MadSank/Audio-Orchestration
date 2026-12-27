// node --test tools/scale.test.mjs   (Node 24 runs the .ts directly)
import assert from "node:assert/strict";
import { test } from "node:test";

import { dialScale, recordSize, scaleFor } from "../src/scale.ts";

test("on a phone, layouts fill the width", () => {
  for (const [w, h] of [[390, 844], [412, 915], [360, 780], [360, 640]]) assert.equal(scaleFor(w, h), w / 390);
});

test("a tablet on its side is scaled to its height, so nothing falls off the screen", () => {
  const k = scaleFor(1280, 800);
  assert.ok(k * 690 <= 800, `${k}`);
  assert.ok(k > 1);
});

test("an upright tablet still has room below, and a very low window stays readable", () => {
  assert.ok(scaleFor(800, 1280) * 690 <= 1280);
  assert.equal(scaleFor(800, 200), 0.6);
});

test("the dial shrinks on a short phone so its tick marks clear the heading, and not on a tall one", () => {
  const top = (cy, k) => cy - Math.sqrt((320 * k) ** 2 - (120 * k + 24) ** 2); // the tick marks at the heading's left edge
  const k = dialScale(435, 1.23, 169);
  assert.ok(Math.abs(top(435, k) - 169) < 0.01);
  assert.ok(k > 0.8);
  assert.equal(dialScale(466, 1.05, 156), 1.05);
  assert.ok(dialScale(100, 1, 200) > 0); // no room at all: still a dial
});

test("the Versions record stays clear of the words under it", () => {
  assert.equal(recordSize(1.05, 914, 40 + 158, 24), 470 * 1.05); // a tall phone: as designed
  const short = recordSize(1.23, 853, 24 + 185, 24); // 16:9
  assert.ok(24 + 185 + short <= 853 - 24 - 88, `${short}`);
  assert.ok(short > 400);
  assert.ok(recordSize(1, 300, 200, 40) >= 200); // no room at all: still a record to tap
});
