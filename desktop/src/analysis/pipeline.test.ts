/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBeatModel, loadSingModel } from "./model";
import { analyseAudio } from "./pipeline";
import { parseBundle } from "../core/bundle";

/** A 4/4 click track at 120 bpm with a louder, higher click on each downbeat, over a chord loop. */
function clicks(seconds: number): Float32Array {
  const y = new Float32Array(Math.trunc(seconds * 44100));
  for (let i = 0; i < y.length; i++) {
    const t = i / 44100;
    const beat = Math.floor(t / 0.5);
    const ph = t - beat * 0.5;
    const down = beat % 4 === 0;
    const bar = Math.floor(beat / 4) % 8;
    const root = [220, 220, 277.18, 277.18, 174.61, 174.61, 246.94, 246.94][bar];
    y[i] = 0.5 * Math.exp(-ph * 40) * Math.sin(2 * Math.PI * (down ? 2200 : 1500) * ph) * (down ? 1 : 0.6)
      + 0.08 * Math.sin(2 * Math.PI * root * t) + 0.05 * Math.sin(2 * Math.PI * root * 1.5 * t);
  }
  return y;
}

describe("analysing a song in the browser", () => {
  it("skips what is too short", async () => {
    const r = await analyseAudio([new Float32Array(44100 * 5)], async (_x, t) => [new Float32Array(t), new Float32Array(t)]);
    expect(r).toEqual({ ok: false, skipped: "length 5 s" });
  });

  it("finds 120 bpm in a click track with the real beat model", async () => {
    const model = readFileSync(resolve(__dirname, "../../public/models/beat_small.onnx"));
    const { run, close } = await loadBeatModel(new Uint8Array(model));
    const y = clicks(60);
    const ears = await loadSingModel(new Uint8Array(readFileSync(resolve(__dirname, "../../public/models/singing.onnx"))));
    const r = await analyseAudio([y, y], run, undefined, ears.run);
    await close();
    await ears.close();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const b = parseBundle(r.bundle)!;
    expect(b.bpm).toBeGreaterThan(117);
    expect(b.bpm).toBeLessThan(123);
    const gaps = b.downbeats.slice(1).map((d, i) => d - b.downbeats[i]);
    const fours = gaps.filter((g) => g === 4).length;
    expect(fours / gaps.length).toBeGreaterThan(0.8);
    expect(b.gainDb).toBeGreaterThan(-20);
    expect(r.walk!.sung!.length).toBe(r.walk!.bars.length);
    expect(Math.max(...r.walk!.sung!)).toBeLessThan(0.5); // nobody sings in a click track
  }, 120_000);
});
