import { expect, test } from "vitest";
import { ctxAt, nextSpeed, SPEEDS, songAt, songSecondsFor, startOffset, wallMsLeft } from "./speed";

test("the speeds are the PC versions' factors, Normal first", () => {
  expect(SPEEDS.map((s) => s.rate)).toEqual([1, 0.8, 1.25, 1.3]);
  expect(SPEEDS[0].name).toBe("Normal");
});

test("Speed cycles Normal → Slowed → Sped up → Nightcore → Normal", () => {
  expect([0, 1, 2, 3].map(nextSpeed)).toEqual([1, 2, 3, 0]);
});

test("the song moves at the part's rate", () => {
  const part = { at: 10, offset: 30, rate: 1.3 };
  expect(songAt(part, 12)).toBeCloseTo(32.6);
  expect(songAt({ ...part, rate: 0.8 }, 15)).toBeCloseTo(34);
  expect(songAt(part, 9)).toBe(30); // before it starts: where it starts
});

test("when the song reaches a place, on the audio clock", () => {
  const part = { at: 10, offset: 30, rate: 0.8 };
  expect(ctxAt(part, 34)).toBeCloseTo(15);
  expect(ctxAt({ ...part, rate: 1.3 }, 32.6)).toBeCloseTo(12);
  for (const rate of [0.8, 1, 1.25, 1.3]) expect(songAt({ ...part, rate }, ctxAt({ ...part, rate }, 47.5))).toBeCloseTo(47.5);
});

test("a fade that starts early starts that much earlier in the song, at its rate", () => {
  expect(startOffset(30, 10, 9.9, 1.3)).toBeCloseTo(29.87);
  expect(startOffset(0.05, 10, 9.9, 1)).toBe(0);
});

test("End on time plans song seconds: 5 minutes at Nightcore is 6:30 of song", () => {
  expect(songSecondsFor(300, 1.3)).toBeCloseTo(390);
  expect(songSecondsFor(300, 0.8)).toBeCloseTo(240);
});

test("a speed change mid-ending moves the clock time it ends", () => {
  // 60 s of listening left at ×1; at ×1.25 the same stretch of song takes 48 s.
  expect(wallMsLeft(60_000, 1, 1.25)).toBeCloseTo(48_000);
  expect(wallMsLeft(48_000, 1.25, 1)).toBeCloseTo(60_000);
});
