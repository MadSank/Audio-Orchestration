import { expect, test } from "vitest";
import { coverColour, spineLook } from "./spine";

const px = (...rgb: [number, number, number][]) => new Uint8ClampedArray(rgb.flatMap(([r, g, b]) => [r, g, b, 255]));

test("a cover's spine colour is its main colour, not washed out by its black or white parts", () => {
  const c = coverColour(px([200, 40, 30], [205, 45, 35], [0, 0, 0], [255, 255, 255]));
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  expect(r).toBeGreaterThan(150);
  expect(g).toBeLessThan(80);
  expect(b).toBeLessThan(80);
});

test("an all-black or all-white cover still gives a usable colour", () => {
  expect(coverColour(px([0, 0, 0], [5, 5, 5]))).toMatch(/^#[0-9a-f]{6}$/);
  expect(coverColour(px([255, 255, 255]))).toMatch(/^#[0-9a-f]{6}$/);
});

test("each song's spine looks the same every time, within a real record's range", () => {
  expect(spineLook("g1")).toEqual(spineLook("g1"));
  for (const k of ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"]) {
    const l = spineLook(k);
    expect(l.height).toBeGreaterThanOrEqual(0.9);
    expect(l.height).toBeLessThanOrEqual(1);
    expect(l.width).toBeGreaterThanOrEqual(0.8);
    expect(l.width).toBeLessThanOrEqual(1.15);
  }
  expect(new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map((k) => JSON.stringify(spineLook(k)))).size).toBeGreaterThan(4);
});
