import { describe, expect, test } from "vitest";
import { armAngleFor, DECK, isTap, needleAt, progressAtAngle, radiusFor } from "./deck";

const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("the tonearm", () => {
  test("the needle sits on the groove the song has reached: rim at the start, by the label at the end", () => {
    for (const p of [0, 0.3, 0.7, 1]) expect(dist(needleAt(armAngleFor(p)), DECK.centre)).toBeCloseTo(radiusFor(p), 6);
    expect(radiusFor(0)).toBe(DECK.rOuter);
    expect(radiusFor(1)).toBeCloseTo(DECK.rInner, 9);
  });

  test("dropping the arm somewhere is the matching place in the song", () => {
    for (const p of [0, 0.25, 0.5, 0.9, 1]) expect(progressAtAngle(armAngleFor(p))).toBeCloseTo(p, 6);
  });

  test("the arm moves one way as the song goes on, and past either end it stays in range", () => {
    const a = armAngleFor(0.2);
    const b = armAngleFor(0.8);
    expect(Math.sign(b - a)).toBe(Math.sign(armAngleFor(1) - armAngleFor(0)));
    expect(progressAtAngle(armAngleFor(0) - 0.5 * Math.sign(b - a))).toBeCloseTo(0, 9);
    expect(progressAtAngle(armAngleFor(1) + 0.5 * Math.sign(b - a))).toBeCloseTo(1, 9);
  });
});

test("a short, still press is a tap; a move or a long hold is not", () => {
  expect(isTap(2, 150)).toBe(true);
  expect(isTap(12, 150)).toBe(false);
  expect(isTap(2, 900)).toBe(false);
});
