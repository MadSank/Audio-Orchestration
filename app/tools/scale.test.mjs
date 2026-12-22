// node --test tools/scale.test.mjs   (Node 24 runs the .ts directly)
import assert from "node:assert/strict";
import { test } from "node:test";

import { scaleFor } from "../src/scale.ts";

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
