import { N_MELS } from "./lite";

/**
 * Is somebody singing? The port of engine/saics/singing.py (and the phone's Singing.kt; keep the
 * three in step): a small network over the picture the beat model already uses, so that portals
 * don't leave or land in the middle of a sung line.
 */
const HOP = 10; // mel frames (50 a second) per answer: one each 0.2 s
const CHUNK = 1000; // mel frames answered for at a time
const BORDER = 100; // frames heard on either side: more than the network can look, so no seams
const SPREAD = 1.5;

/** (t x 128 flattened, t) -> t / HOP logits. */
export type SingRun = (x: Float32Array, t: number) => Promise<Float32Array>;

/** How likely singing is, 0 to 1, for each HOP frames of the log mel. */
export async function singing(spect: Float32Array, run: SingRun): Promise<Float64Array> {
  const n = Math.floor(spect.length / N_MELS / HOP) * HOP;
  const mean = new Float64Array(N_MELS);
  for (let i = 0; i < n; i++) for (let k = 0; k < N_MELS; k++) mean[k] += spect[i * N_MELS + k] / n;
  const out = new Float64Array(n / HOP);
  for (let start = 0; start < n; start += CHUNK) {
    const a = Math.max(0, start - BORDER);
    const b = Math.min(n, start + CHUNK + BORDER);
    const x = new Float32Array((b - a) * N_MELS);
    for (let i = 0; i < x.length; i++) x[i] = (spect[a * N_MELS + i] - mean[i % N_MELS]) / SPREAD;
    const y = await run(x, b - a);
    for (let i = start / HOP; i < Math.min(n, start + CHUNK) / HOP; i++) out[i] = 1 / (1 + Math.exp(-y[i - a / HOP]));
  }
  return out;
}

/** The mean of `p` over each beat (the last one: half a second). */
export function perBeat(p: Float64Array, beats: Float64Array): Float64Array {
  const step = HOP / 50;
  return beats.map((b, i) => {
    if (!p.length) return 0;
    const end = i + 1 < beats.length ? beats[i + 1] : b + 0.5;
    const lo = Math.min(p.length - 1, Math.max(0, Math.floor(b / step + 0.5)));
    const hi = Math.max(lo + 1, Math.min(p.length, Math.floor(end / step + 0.5)));
    let sum = 0;
    for (let k = lo; k < hi; k++) sum += p[k];
    return sum / (hi - lo);
  });
}
