import assert from "node:assert/strict";
import { test } from "node:test";

import { fitTitle, lineWidth } from "../src/fit.ts";

const W = 338;
const long = "The Night We Met Under the Broken Streetlights of the Old Harbour Town";

test("a title fills the width, whatever its length", () => {
  for (const t of ["Snowfall Memory", "Everything I Wanted", "Midnight City Lights", "Come Back Home Again Tonight"]) {
    for (const l of fitTitle(t, W, 84)) {
      const w = lineWidth(l.text, l.face) * l.size;
      assert.ok(w <= W && (w > W * 0.93 || l.size === 84), `${l.text}: ${w}`);
    }
  }
});

test("a short title is set wide and a long one narrow", () => {
  assert.equal(fitTitle("Halo", W, 84)[0].face, "Archivo-W125");
  assert.ok(fitTitle(long, W, 84).every((l) => l.face !== "Archivo-W125"));
});

test("no word is lost, broken or moved, and it stays within three lines", () => {
  for (const t of ["Halo", long, "a b", "Supercalifragilisticexpialidocious"]) {
    const lines = fitTitle(t, W, 84);
    assert.ok(lines.length <= 3);
    assert.equal(lines.map((l) => l.text).join(" "), t);
    assert.ok(lines.every((l) => l.size > 8 && l.size <= 84));
  }
});

test("the lines never stand taller than the room given", () => {
  const lines = fitTitle("Up In Air", W, 84, 120);
  assert.ok(lines.reduce((h, l) => h + l.size, 0) <= 120.01);
});

test("Japanese and Telugu titles fit too, by a safe guess at their letters", () => {
  assert.ok(fitTitle("夜に駆ける", W, 84).every((l) => l.size * 5 <= W + 1));
  assert.ok(fitTitle("సామజవరగమన", W, 84).every((l) => l.size > 8));
});

test("nothing gives nothing", () => assert.deepEqual(fitTitle("  ", W, 84), []));
