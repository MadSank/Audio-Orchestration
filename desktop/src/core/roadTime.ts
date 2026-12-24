/** Where the song's beats lie on the road ahead (ui/road.ts). Bars come from the song's own downbeats, never from fours. */
import type { Section } from "./bundle";

/** The fractional beat at `s` seconds. Outside the beats known, the nearest gap carries on. */
export function beatAt(beats: number[], s: number): number {
  const n = beats.length;
  if (n < 2) return s * 2;
  let lo = 0;
  let hi = n - 2;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (beats[m] <= s) lo = m;
    else hi = m - 1;
  }
  return lo + (s - beats[lo]) / Math.max(0.05, beats[lo + 1] - beats[lo]);
}

/** Beats the road moves this frame. With the song it rolls on, unjolted by a jump; under the hand it goes wherever the record is turned. */
export function ride(was: number | null, at: number, held: boolean, on: boolean, dt: number): number {
  if (was == null) return 0;
  const by = at - was;
  return held || (by >= 0 && by <= 1) ? by : on ? dt * 2 : 0;
}

/** The line just passed and those up to `ahead` beats on, nearest first; `one`: a bar starts there. */
export function beatLines(downbeats: number[], from: number, ahead: number): { beat: number; one: boolean }[] {
  const out: { beat: number; one: boolean }[] = [];
  const first = Math.floor(from);
  let d = downbeats.findIndex((x) => x >= first);
  for (let beat = first; beat <= from + ahead; beat++) {
    const one = d >= 0 && downbeats[d] === beat;
    if (one) d = d + 1 < downbeats.length ? d + 1 : -1;
    out.push({ beat, one });
  }
  return out;
}

/** A song with no analysis: a steady road, two lines a second, and no bars marked. */
export function fakeBeats(duration: number): { beats: number[]; downbeats: number[] } {
  return { beats: Array.from({ length: Math.max(2, Math.ceil(duration * 2) + 1) }, (_, i) => i / 2), downbeats: [] };
}

/** The section's group at `bar` (parts that sound alike share one), or null. */
export function groupAt(sections: Section[], bar: number): number | null {
  return sections.find((s) => bar >= s.startBar && bar < s.endBar)?.group ?? null;
}
