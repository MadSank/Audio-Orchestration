import assert from "node:assert/strict";
import { test } from "node:test";

import { fitTitle, leading, lineWidth } from "../src/fit.ts";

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

test("a long title written without spaces is set over more lines, not tiny", () => {
  const t = "夜空に浮かぶ月の光が静かに街を照らしている"; // 21 letters
  const lines = fitTitle(t, W, 84);
  assert.ok(lines.length > 1 && lines.length <= 3);
  assert.equal(lines.map((l) => l.text).join(""), t);
  assert.ok(lines.every((l) => l.size >= 30), JSON.stringify(lines));
});

test("a line never starts with a mark that ends one, or ends with one that opens", () => {
  for (const t of ["あいうえおかきくけこ、さしすせそたちつてと。", "あいうえおかきくけ「こさしすせそたちつてと」", "スーパーデラックスウルトラショー"]) {
    const lines = fitTitle(t, W, 84);
    for (const l of lines.slice(1)) assert.ok(!/^[、。」ー]/.test(l.text), l.text);
    for (const l of lines.slice(0, -1)) assert.ok(!/「$/.test(l.text), l.text);
  }
});

test("words beside letters without spaces keep their own spaces", () => {
  const lines = fitTitle("Yoru ni 駆ける物語と音楽のすべて Remix", W, 84);
  assert.equal(lines.map((l) => l.text).join("").replace(/ /g, ""), "Yoruni駆ける物語と音楽のすべてRemix");
  assert.ok(lines.every((l) => l.text === l.text.trim()));
});

test("tall scripts get the height they need, and the room counts it", () => {
  assert.equal(leading("Halo, it’s é"), 1.1);
  assert.ok(leading("సామజవరగమన") >= 1.45);
  assert.ok(leading("तुम ही हो") >= 1.45);
  assert.ok(leading("夜に駆ける") > 1.1);
  const lines = fitTitle("సామజ వరగమన", W, 84, 120);
  assert.ok(lines.reduce((h, l) => h + (l.size * leading(l.text)) / 1.1, 0) <= 120.01);
});
