// node --test tools/scale.test.mjs   (Node 24 runs the .ts directly)
import assert from "node:assert/strict";
import { test } from "node:test";

import { dialCentre, scaleFor } from "../src/scale.ts";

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

test("the dial starts below the heading on a short phone, and stays put on a tall one", () => {
  const top = (h, k, cy) => cy - Math.sqrt((320 * k) ** 2 - (120 * k + 24) ** 2); // its tick marks at the heading's left edge
  const short = dialCentre(853, 1.23, 140);
  assert.ok(top(853, 1.23, short) >= 140);
  assert.ok(short < 853 * 0.6); // still about the middle, so the names below it fit
  assert.equal(dialCentre(914, 1.05, 150), Math.round(914 * 0.51));
});
