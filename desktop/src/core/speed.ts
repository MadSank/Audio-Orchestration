/**
 * Speed: plain varispeed made live from the song playing (pitch moves with speed, like a record),
 * at the factors the PC's versions use (engine/saics/versions.py). A part of a song plays from
 * `offset` song seconds at context time `at`, `rate` song seconds per second.
 */

export const SPEEDS = [
  { name: "Normal", rate: 1 },
  { name: "Slowed", rate: 0.8 },
  { name: "Sped up", rate: 1.25 },
  { name: "Nightcore", rate: 1.3 },
] as const;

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
