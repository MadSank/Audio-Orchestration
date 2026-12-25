import assert from "node:assert/strict";
import { test } from "node:test";

import { barFrac, barsOn, clock, lineMove, secondsAt, stillWaiting, totalBars } from "../src/timeline.ts";

const bars = [1, 3, 5, 8, 10];

test("bars and seconds agree, before the first downbeat too", () => {
  for (const s of [0, 1, 2.5, 6, 9.9]) assert.ok(Math.abs(secondsAt(bars, barFrac(bars, s)) - s) < 1e-9);
  assert.equal(barFrac(bars, 6.5), 2.5);
  assert.equal(totalBars(bars, 10), 4);
});

test("a song with no analysis counts two-second bars", () => {
  assert.equal(barFrac(null, 7), 3.5);
  assert.equal(secondsAt(null, 3.5), 7);
  assert.equal(totalBars(null, 60), 30);
});

test("moving by bars lands on a bar and stays in the song", () => {
  assert.equal(barsOn(bars, 10, 3.2, 1), 5);
  assert.equal(barsOn(bars, 10, 3.2, -9), 1);
  assert.equal(barsOn(bars, 10, 3.2, 99), 8);
  assert.equal(barsOn(null, 0, 0, 4), 0);
});

test("clock", () => {
  assert.equal(clock(187.9), "3:07");
  assert.equal(clock(-1), "0:00");
  assert.equal(clock(NaN), "0:00");
});

test("the line goes straight to a new song's place, and to the right one once its length is known", () => {
  const a = { key: "a", length: 240 };
  assert.equal(lineMove(a, { key: "b", length: 240 }, 0), "set");
  assert.equal(lineMove(a, { key: "a", length: 120 }, 0), "set");
  assert.equal(lineMove(a, a, 0.3), "run");
  assert.equal(lineMove(a, a, 5), "swing");
  assert.equal(lineMove(a, a, -5), "swing");
});

test("a seek waits for the player: until Play when paused, never into another song", () => {
  const w = { pos: 150, t: 1000, key: "a" };
  assert.ok(stillWaiting(w, { pos: 60, key: "a", playing: false }, 60_000));
  assert.ok(stillWaiting(w, { pos: 60, key: "a", playing: true }, 2000));
  assert.ok(!stillWaiting(w, { pos: 150.8, key: "a", playing: true }, 1500));
  assert.ok(!stillWaiting(w, { pos: 60, key: "a", playing: true }, 6000)); // it never came
  assert.ok(!stillWaiting(w, { pos: 60, key: "b", playing: false }, 1500));
});
