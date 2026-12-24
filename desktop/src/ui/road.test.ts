import { describe, expect, it } from "vitest";
import { Road } from "./road";

const hills = (r: Road) => r.land().map((x) => `${x.z.toFixed(3)}:${x.h[5].toFixed(4)}:${x.h[60].toFixed(4)}`);

describe("the road under a hand on the record", () => {
  it("goes back over the same hills, however far", () => {
    const r = new Road();
    const before = hills(r);
    for (let i = 0; i < 40; i++) r.travel(0.7);
    expect(hills(r)).not.toEqual(before);
    for (let i = 0; i < 40; i++) r.travel(-0.7);
    expect(hills(r)).toEqual(before);
  });
  it("never leaves a gap in front or on the horizon, going back past where it began", () => {
    const r = new Road();
    for (let i = 0; i < 30; i++) r.travel(-1.3);
    const z = r.land().map((x) => x.z);
    expect(z[0]).toBeLessThanOrEqual(0.55 + 1e-6);
    expect(z[z.length - 1]).toBeGreaterThanOrEqual(15 - 0.36);
    z.slice(1).forEach((v, i) => expect(v - z[i]).toBeCloseTo(0.36, 5));
  });
});
