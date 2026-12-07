import { describe, expect, it } from "vitest";
import type { Jump } from "./bundle";
import { EndOnTime, endPlan } from "./endOnTime";
import { planLength } from "./fit";

const barT = Array.from({ length: 33 }, (_, i) => 1 + 2 * i);
barT[32] = 66;
const J = (fromBar: number, toBar: number): Jump => ({ fromBar, toBar, score: 0.8, kind: "repeat", label: `${fromBar}>${toBar}` });

describe("EndOnTime", () => {
  it("takes the plan's jumps in order, at their bars, then ends", () => {
    const plan = planLength(barT, [J(24, 8)], 89, 20)!; // 8 s to bar 24, back to 8, then 49 s, twice
    expect(plan.jumps.length).toBe(2);
    const e = new EndOnTime(plan, 32);
    const steps = [];
    for (const b of [21, 22, 23, 24]) steps.push(e.step(b));
    expect(steps.map((s) => s.kind)).toEqual(["play", "play", "play", "jump"]);
    expect(steps[3]).toMatchObject({ kind: "jump", toBar: 8 });
    for (let b = 9; b < 24; b++) expect(e.step(b).kind).toBe("play");
    expect(e.step(24)).toMatchObject({ kind: "jump", toBar: 8 });
    for (let b = 9; b < 32; b++) expect(e.step(b).kind).toBe("play");
    expect(e.step(32).kind).toBe("end");
  });

  it("gives up (lost) when the song is somewhere the plan didn't expect", () => {
    const plan = planLength(barT, [J(24, 8)], 57, 20)!;
    const e = new EndOnTime(plan, 32);
    expect(e.step(21).kind).toBe("play");
    expect(e.step(5).kind).toBe("lost"); // a seek or Previous moved the song
  });
});

describe("endPlan", () => {
  it("lands within 3 % when it can", () => {
    const p = endPlan(barT, [J(24, 8)], 89, 20)!;
    expect(p.seconds).toBeCloseTo(89);
  });

  it("allows 6 % when 3 % finds nothing, so a timer still ends on the music", () => {
    expect(planLength(barT, [J(24, 8)], 93, 20, 0.03 * 93)).toBeNull(); // 4 s off is more than 3 %
    const p = endPlan(barT, [J(24, 8)], 93, 20)!;
    expect(p.seconds).toBeCloseTo(89);
  });

  it("still says no when even 6 % can't be reached", () => {
    expect(endPlan(barT, [J(24, 8)], 73, 20)).toBeNull(); // 57 or 89: 16 s off either way
  });
});
