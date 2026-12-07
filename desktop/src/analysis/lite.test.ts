/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as Lite from "./lite";

/** The TS port against engine/saics/lite.py, value by value (the same checks as LiteTest.kt). */
const golden = JSON.parse(readFileSync(resolve(__dirname, "../../../engine/tests/golden/lite.json"), "utf-8"));

const ROOT: Record<string, number> = { I: 110, A: 220, B: 277.18, C: 174.61, D: 311.13, O: 146.83 };
function song(): Float32Array {
  const plan: string = golden.plan;
  const n = Math.trunc(4 * plan.length * 4 * 0.5 * 44100);
  const totalBeats = Math.trunc(n / 22050);
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / 44100;
    const beat = Math.floor(t / 0.5);
    const letter = plan[Math.min(Math.trunc(Math.min(beat, totalBeats - 1) / 16), plan.length - 1)];
    const f = ROOT[letter];
    const step = (beat % 4) * 0.25;
    const phase = t - beat * 0.5;
    const click = Math.exp(-phase * 30) * Math.sin(2 * Math.PI * 1800 * phase);
    y[i] = 0.3 * Math.sin(2 * Math.PI * f * (1 + step) * t) + 0.15 * Math.sin(2 * Math.PI * f * 1.5 * t) + 0.2 * click * (beat % 4 === 0 ? 2 : 1);
  }
  return y;
}
const y44 = song();
const y22 = Lite.halve(y44);
const beats = Float64Array.from({ length: Math.trunc(y44.length / 22050) }, (_, i) => i * 0.5);

function close(a: ArrayLike<number>, b: ArrayLike<number>, tol: number) {
  expect(b.length).toBe(a.length);
  for (let i = 0; i < a.length; i++) expect(Math.abs(a[i] - b[i])).toBeLessThanOrEqual(tol);
}

describe("lite analysis port", () => {
  it("halves to 22.05 kHz", () => {
    expect(y22.length).toBe(golden.y22_len);
    for (const [k, v] of Object.entries(golden.y22_at)) expect(Math.abs(y22[Number(k)] - (v as number))).toBeLessThanOrEqual(2e-5);
  });

  it("makes Beat This!'s log-mel input", () => {
    const spect = Lite.logMel(y22);
    expect(spect.length / Lite.N_MELS).toBe(golden.mel_frames);
    for (const [k, row] of Object.entries(golden.mel)) close(row as number[], spect.subarray(Number(k) * Lite.N_MELS, (Number(k) + 1) * Lite.N_MELS), 2e-3);
  });

  it("chunks the song like the model expects", () => {
    expect(Lite.chunkStarts(4000)).toEqual(golden.chunk_starts);
    expect(Lite.chunkStarts(800)).toEqual(golden.chunk_starts_short);
  });

  it("covers every frame, the earlier chunk winning", () => {
    const n = 4000;
    const [b] = Lite.framesToLogits(new Float32Array(n * Lite.N_MELS), (_x, t) => [new Float32Array(t).fill(1), new Float32Array(t)]);
    expect(Array.from(b).filter((v) => v !== 1).length).toBe(0);
  });

  it("finds peaks", () => {
    const logits = [-2, -1, 3, -1, -5, 1, 2, 2, 1, -3, -3, -3, 0.5, -1, -1, -1, -1, 4];
    close(golden.peaks, Lite.peaks(Float64Array.from(logits)), 1e-9);
  });

  it("averages features per beat", () => {
    const f = Lite.beatFeatures(y22, beats);
    for (const k of Object.keys(golden.chroma_b)) {
      const i = Number(k);
      close(golden.chroma_b[k], f.chroma[i], 2e-3);
      close(golden.mfcc_b[k], f.mfcc[i], 0.05);
      expect(Math.abs(golden.onset_b[k] - f.onset[i])).toBeLessThanOrEqual(2e-3);
      expect(Math.abs(golden.rms_b[k] - f.rms[i])).toBeLessThanOrEqual(2e-4);
    }
  });

  it("gives the same bars, sections and jumps", () => {
    const raw = Array.from({ length: Math.trunc((beats.length + 3) / 4) }, (_, i) => i * 4);
    const r = Lite.analyse(y22, y44.length / 44100, beats, raw);
    expect(r.downbeats).toEqual(golden.downbeats);
    expect(r.sections.map((s) => [s.startBar, s.endBar, s.group])).toEqual(golden.sections);
    expect(r.jumps.length).toBe(golden.jumps.length);
    golden.jumps.forEach((j: [number, number, number, string, string], i: number) => {
      expect(r.jumps[i].fromBar).toBe(j[0]);
      expect(r.jumps[i].toBar).toBe(j[1]);
      expect(Math.abs(r.jumps[i].score - j[2])).toBeLessThanOrEqual(1e-3);
      expect(r.jumps[i].label).toBe(j[4]);
    });
    expect(r.outroBar).toBe(golden.outro_bar);
  });

  it("never assumes 4/4", () => {
    const g = golden.regularize;
    expect(Lite.regularizeDownbeats(g.raw, 46, new Float64Array(46).fill(1))).toEqual(g.out);
  });

  it("measures loudness", () => {
    expect(Math.abs(Lite.integratedLufs([y44, y44]) - golden.lufs)).toBeLessThanOrEqual(0.01);
  });

  it("writes a bundle the player reads", async () => {
    const { parseBundle } = await import("../core/bundle");
    const r: Lite.Result = {
      beats: Float64Array.from({ length: 9 }, (_, i) => i * 0.5), downbeats: [0, 4, 8],
      sections: [{ startBar: 0, endBar: 2, group: 0 }], jumps: [{ fromBar: 1, toBar: 0, score: 0.8, kind: "repeat", label: "A1:2 → A1:1" }], outroBar: 2,
    };
    const b = parseBundle(Lite.toJson(r, -10, 4.5))!;
    expect(b.gainDb).toBeCloseTo(-4, 9);
    expect(b.jumps.length).toBe(1);
    expect(b.bpm).toBeCloseTo(120, 9);
    expect(b.downbeats).toEqual([0, 4, 8]);
  });
});
