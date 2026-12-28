/**
 * Speed: plain varispeed made live from the song playing (pitch moves with speed, like a record),
 * at the factors the PC's versions use (engine/saics/versions.py), each song from its own tempo as
 * on the phone (Speed.kt; app/tools/speeds.test.mjs keeps the two the same). A part of a song plays from
 * `offset` song seconds at context time `at`, `rate` song seconds per second.
 */

export const SPEEDS = [
  { name: "Normal", rate: 1, low: 1, high: 1 },
  { name: "Slowed", rate: 0.8, low: 0.7, high: 0.9 },
  { name: "Sped up", rate: 1.25, low: 1.1, high: 1.4 },
  { name: "Nightcore", rate: 1.3, low: 1.15, high: 1.45 },
] as const;

/** The tempo the factors above are right for; other songs aim at the same tempo instead. */
const REF_BPM = 108;

/**
 * The rate for speed `i` on a song at `bpm`: a fast song is slowed more and sped up less, within the
 * speed's limits. No tempo: the plain factor. A file already slowed (`version`) isn't slowed again,
 * nor a fast one sped up.
 */
export function rateFor(i: number, bpm: number | undefined, version: string): number {
  const c = SPEEDS[i];
  const has = version.toLowerCase().split("+").map((x) => x.trim());
  if (c.rate < 1 && has.includes("slowed")) return 1;
  if (c.rate > 1 && (has.includes("sped up") || has.includes("nightcore"))) return 1;
  if (!bpm || !(bpm > 0) || c.rate === 1) return c.rate;
  return Math.round(Math.min(c.high, Math.max(c.low, (c.rate * REF_BPM) / bpm)) * 100) / 100;
}

export interface Part {
  at: number;
  offset: number;
  rate: number;
}

export const nextSpeed = (i: number): number => (i + 1) % SPEEDS.length;

/** Seconds into the song at context time `t` (before the part starts: where it starts). */
export const songAt = (p: Part, t: number): number => p.offset + Math.max(0, t - p.at) * p.rate;

/** The context time the part reaches `songSeconds`. */
export const ctxAt = (p: Part, songSeconds: number): number => p.at + (songSeconds - p.offset) / p.rate;

/** A part meant to be at `offset` at `when` but started at `start`: where in the song it starts. */
export const startOffset = (offset: number, when: number, start: number, rate: number): number =>
  Math.max(0, offset - (when - start) * rate);

/** End on time: the song seconds that `wallSeconds` of listening takes at `rate`. */
export const songSecondsFor = (wallSeconds: number, rate: number): number => wallSeconds * rate;

/** The listening time left when the speed changes from `oldRate` to `newRate`. */
export const wallMsLeft = (msLeft: number, oldRate: number, newRate: number): number => (msLeft * oldRate) / newRate;
