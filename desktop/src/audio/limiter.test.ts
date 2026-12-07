import { describe, expect, it } from "vitest";
import { LIMIT_RANGE, limitCurve, softLimit } from "./limiter";

// The phone's Renderer.kt limit(), written out: unchanged up to 0.9, then a tanh knee towards 1.
const kotlin = (x: number) => {
  const a = Math.abs(x);
  if (a <= 0.9) return x;
  const y = 0.9 + 0.1 * Math.tanh((a - 0.9) / 0.1);
  return x < 0 ? -y : y;
};

describe("softLimit", () => {
  it("matches the phone's limiter", () => {
    for (const x of [-3.2, -1.47, -1, -0.95, -0.9, -0.5, 0, 0.3, 0.9, 0.91, 1, 1.2, 1.47, 3.2]) expect(softLimit(x)).toBeCloseTo(kotlin(x), 9);
  });

  it("leaves everything up to 0.9 alone and never goes past 1", () => {
    for (let x = -0.9; x <= 0.9; x += 0.01) expect(softLimit(x)).toBe(x);
    for (const x of [1, 1.5, 3, 10]) {
      expect(softLimit(x)).toBeLessThanOrEqual(1);
      expect(softLimit(-x)).toBeGreaterThanOrEqual(-1);
    }
  });
});

describe("limitCurve", () => {
  it("is the limiter drawn over ±LIMIT_RANGE, for a WaveShaper fed 1/LIMIT_RANGE of the signal", () => {
    const n = 8193;
    const c = limitCurve(n);
    expect(c.length).toBe(n);
    // WaveShaper: input u in [-1, 1] reads the curve at (u + 1) / 2 * (n - 1).
    const at = (u: number) => c[Math.round(((u + 1) / 2) * (n - 1))];
    expect(at(0)).toBeCloseTo(0, 6);
    expect(at(0.5 / LIMIT_RANGE)).toBeCloseTo(0.5, 3); // a quiet sample comes out as it went in
    expect(at(1.47 / LIMIT_RANGE)).toBeCloseTo(kotlin(1.47), 3);
    expect(at(-1)).toBeCloseTo(kotlin(-LIMIT_RANGE), 6);
    expect(Math.max(...c)).toBeLessThanOrEqual(1);
  });

  it("covers the loudest a song can get: +10 dB on a full-scale peak", () => {
    expect(LIMIT_RANGE).toBeGreaterThanOrEqual(10 ** (10 / 20));
  });
});
