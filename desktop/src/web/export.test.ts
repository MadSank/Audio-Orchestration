import { describe, expect, it } from "vitest";
import { encodeWav, lengthName, limitPeak, renderPlan } from "./export";

const SR = 1000;
const ramp = (n: number) => Float32Array.from({ length: n }, (_, i) => i / n);

describe("renderPlan", () => {
  it("is the segments one after another, as long as their sum", () => {
    const src = [ramp(10_000)];
    const out = renderPlan(src, SR, [[0, 4], [2, 10]], 0.02);
    expect(out[0].length).toBe(12 * SR);
    expect(out[0][1000]).toBeCloseTo(src[0][1000]); // well inside the first segment
    expect(out[0][4000 + 3000]).toBeCloseTo(src[0][2000 + 3000]); // well inside the second
  });

  it("crossfades at the seam: halfway each, so a steady signal stays steady", () => {
    const one = [new Float32Array(10_000).fill(0.5)];
    const out = renderPlan(one, SR, [[0, 4], [2, 10]], 0.02);
    for (const i of [3990, 3995, 4000, 4005, 4009]) expect(out[0][i]).toBeCloseTo(0.5, 5);
  });

  it("fades in over a few milliseconds when it starts mid-song (an intro cut), so it doesn't click", () => {
    const one = [new Float32Array(10_000).fill(0.5)];
    const cut = renderPlan(one, SR, [[2, 10]], 0.02);
    expect(cut[0][0]).toBeCloseTo(0);
    expect(cut[0][100]).toBeCloseTo(0.5);
    const whole = renderPlan(one, SR, [[0, 10]], 0.02);
    expect(whole[0][0]).toBeCloseTo(0.5); // from the very start: as it is
  });

  it("applies the song's loudness gain and keeps every channel", () => {
    const out = renderPlan([ramp(4000), ramp(4000)], SR, [[0, 4]], 0.02, 0.5);
    expect(out).toHaveLength(2);
    expect(out[1][2000]).toBeCloseTo(0.25);
  });
});

describe("encodeWav", () => {
  it("writes a 16-bit PCM WAV header and clamps the samples", () => {
    const bytes = encodeWav([Float32Array.from([0, 1, -1, 2])], 44100);
    const v = new DataView(bytes.buffer);
    const text = (o: number) => String.fromCharCode(...bytes.slice(o, o + 4));
    expect(text(0)).toBe("RIFF");
    expect(text(8)).toBe("WAVE");
    expect(v.getUint32(24, true)).toBe(44100);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(8);
    expect([0, 1, 2, 3].map((i) => v.getInt16(44 + 2 * i, true))).toEqual([0, 32767, -32767, 32767]);
  });
});

describe("lengthName", () => {
  it("names the file by the song and its new length, with no path characters", () => {
    expect(lengthName("AC/DC: Back?", 90.4)).toBe("AC-DC- Back- (1m30s).wav");
  });
});

describe("limitPeak", () => {
  it("turns the whole file down when the loudness gain would clip, and leaves it alone otherwise", () => {
    const loud = [Float32Array.from([0.5, -2, 1])];
    limitPeak(loud);
    expect(Math.max(...loud[0].map(Math.abs))).toBeCloseTo(0.99);
    expect(loud[0][0]).toBeCloseTo(0.2475);
    const quiet = [Float32Array.from([0.5, -0.9])];
    limitPeak(quiet);
    expect([...quiet[0]]).toEqual([0.5, Float32Array.from([-0.9])[0]]);
  });
});
