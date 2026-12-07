import { describe, expect, it } from "vitest";
import type { Jump } from "./bundle";
import { fitLength, planLength } from "./fit";

// 32 bars of 2 s from 1 s (a 1 s pickup), audio ends at 66 s: the song is 66 s long.
const barT = Array.from({ length: 33 }, (_, i) => 1 + 2 * i);
barT[32] = 66;
const J = (fromBar: number, toBar: number, score = 0.8, kind = "repeat"): Jump => ({ fromBar, toBar, score, kind, label: `${fromBar}>${toBar}` });
// Bar 24 sounds like bar 8 (16 bars, 32 s, apart), both ways.
const jumps = [J(24, 8), J(8, 24)];

const total = (segs: [number, number][]) => segs.reduce((s, [a, b]) => s + b - a, 0);

describe("planLength", () => {
  it("plays the song straight when the target is its own length", () => {
    const p = planLength(barT, jumps, 66)!;
    expect(p.segments).toEqual([[0, 66]]);
    expect(p.jumps).toEqual([]);
    expect(p.seconds).toBe(66);
  });

  it("lengthens with a back jump and still ends at the real ending", () => {
    const p = planLength(barT, jumps, 98)!;
    expect(p.jumps.map((j) => j.label)).toEqual(["24>8"]);
    expect(p.segments).toEqual([[0, barT[24]], [barT[8], 66]]);
    expect(total(p.segments)).toBeCloseTo(98);
    expect(p.segments.at(-1)![1]).toBe(66);
  });

  it("repeats a jump to go longer still", () => {
    const p = planLength(barT, jumps, 130)!;
    expect(p.jumps.map((j) => j.label)).toEqual(["24>8", "24>8"]);
    expect(p.seconds).toBeCloseTo(130);
  });

  it("shortens with a forward jump", () => {
    const p = planLength(barT, jumps, 34)!;
    expect(p.jumps.map((j) => j.label)).toEqual(["8>24"]);
    expect(p.seconds).toBeCloseTo(34);
  });

  it("gets as close as the bars allow, within half a bar of slack, and says so", () => {
    const p = planLength(barT, jumps, 99)!;
    expect(p.seconds).toBeCloseTo(98);
    expect(p.off).toBeCloseTo(-1);
  });

  it("returns null when no run of jumps comes within a bar of the target", () => {
    expect(planLength(barT, jumps, 50)).toBeNull();
    expect(planLength(barT, [], 98)).toBeNull();
  });

  it("ignores weak jumps and jumps that would make a stutter", () => {
    expect(planLength(barT, [J(24, 8, 0.3)], 98)).toBeNull();
    expect(planLength(barT, [J(10, 8)], 70)?.seconds).toBe(70); // once is fine
    expect(planLength(barT, [J(10, 8)], 74)).toBeNull(); // twice back to back is a stutter
  });

  it("may start at a later section to shorten, as an editor cuts an intro", () => {
    expect(planLength(barT, [], 49, 0, 0.5)).toBeNull();
    const p = planLength(barT, [], 49, 0, 0.5, [8])!;
    expect(p.segments).toEqual([[barT[8], 66]]);
    expect(p.jumps).toEqual([]);
  });

  it("prefers the real start over a later one when both fit", () => {
    expect(planLength(barT, jumps, 98, 0, 1, [8, 16])!.segments[0][0]).toBe(0);
  });

  it("plans from a bar in the middle (End on time)", () => {
    // From bar 20 (41 s in): straight to the end is 25 s; 57 s needs one trip back through 24>8.
    const p = planLength(barT, jumps, 57, 20)!;
    expect(p.segments).toEqual([[barT[20], barT[24]], [barT[8], 66]]);
    expect(p.jumps.map((j) => j.fromBar)).toEqual([24]);
  });
});

describe("fitLength", () => {
  it("is the plan's seconds for each target it can reach", () => {
    expect(fitLength(barT, jumps, [34, 66, 98, 50]).map((p) => p?.seconds ?? null)).toEqual([34, 66, 98, null]);
  });
});
