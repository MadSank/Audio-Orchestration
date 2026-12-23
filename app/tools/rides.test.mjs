import assert from "node:assert/strict";
import test from "node:test";

import { clock, songsAndJumps, stoppedEarlier } from "../src/rides.ts";

test("times read as on the player", () => {
  assert.equal(clock(56.2), "0:56");
  assert.equal(clock(119.7), "1:59"); // never 1:60
  assert.equal(clock(605), "10:05");
});

test("the ride in one line", () => {
  const at = new Date(2026, 11, 22, 18, 2).getTime();
  const row = (kind, min) => ({ kind, at: at + min * 60000 });
  assert.equal(songsAndJumps([row("song", 0), row("jump", 1), row("jump", 2), row("mix", 3), row("song", 68)]), "18:02 TO 19:10 · 2 SONGS · 2 JUMPS · 1 MIX");
  assert.equal(songsAndJumps([row("song", 0)]), "18:02 TO 18:02 · 1 SONG · 0 JUMPS · 0 MIXES");
});

test("jumps stopped on earlier rides are listed apart, so they can be allowed again", () => {
  const jump = (uri, from, to) => ({ kind: "jump", uri, from, to });
  const ride = [{ kind: "song", uri: "a", from: 0, to: 0 }, jump("a", 120.84, 33.82)];
  const stopped = [jump("a", 120.9, 33.8), jump("a", 95.94, 8.94), jump("b", 120.84, 33.82)];
  assert.deepEqual(stoppedEarlier(ride, stopped), [stopped[1], stopped[2]]);
  assert.deepEqual(stoppedEarlier([], stopped), stopped); // after Clear
});
