import { describe, expect, it } from "vitest";
import { perBeat, singing } from "./singing";

/** The same checks as engine/tests/test_singing.py. */
describe("hearing where somebody sings", () => {
  it("gives each answer to its own frames, whatever the length", async () => {
    for (const n of [7, 10, 995, 1000, 1010, 2357, 4000]) {
      const x = Float32Array.from({ length: n * 128 }, () => Math.random());
      // a network that answers with the mean of its ten frames, first band
      const p = await singing(x, async (y, t) => Float32Array.from({ length: t / 10 }, (_, i) => {
        let s = 0;
        for (let k = 0; k < 10; k++) s += y[(i * 10 + k) * 128] / 10;
        return s;
      }));
      const m = Math.floor(n / 10) * 10;
      let mean = 0;
      for (let k = 0; k < m; k++) mean += x[k * 128] / m;
      expect(p.length).toBe(m / 10);
      for (let i = 0; i < m / 10; i++) {
        let s = 0;
        for (let k = 0; k < 10; k++) s += (x[(i * 10 + k) * 128] - mean) / 1.5 / 10;
        expect(p[i]).toBeCloseTo(1 / (1 + Math.exp(-s)), 5);
      }
    }
  });

  it("gives a beat the mean of its stretch", () => {
    const got = perBeat(Float64Array.from([0, 1, 1, 0, 0.5]), Float64Array.from([0, 0.2, 0.6, 5]));
    [0, 1, 0.25, 0.5].forEach((v, i) => expect(got[i]).toBeCloseTo(v, 9));
    expect([...perBeat(new Float64Array(0), Float64Array.from([1, 2]))]).toEqual([0, 0]);
  });
});
