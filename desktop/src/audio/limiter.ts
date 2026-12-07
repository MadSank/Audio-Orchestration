/**
 * The phone's soft limiter (Renderer.kt `limit`), for the website: each song is turned to -14 LUFS
 * with up to +10 dB, so a quiet song with sharp peaks goes past full scale (experiments/03: 15 of
 * 150 songs). Unchanged up to KNEE, then a tanh knee that never passes 1.
 */
const KNEE = 0.9;

export function softLimit(x: number): number {
  const a = Math.abs(x);
  if (a <= KNEE) return x;
  const y = KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE));
  return x < 0 ? -y : y;
}

/** How far past full scale the curve reaches: +10 dB of boost on a full-scale peak is 3.16. */
export const LIMIT_RANGE = 4;

/**
 * softLimit drawn over ±LIMIT_RANGE, for a WaveShaperNode fed the signal times 1/LIMIT_RANGE (a
 * WaveShaper holds anything past ±1 at its last value, so the range has to fit inside it).
 */
export function limitCurve(n = 8193): Float32Array<ArrayBuffer> {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = softLimit(((2 * i) / (n - 1) - 1) * LIMIT_RANGE);
  return c;
}
