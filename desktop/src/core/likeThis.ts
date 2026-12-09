/** More like this (Round 4 experiment): songs in a compatible key near a song's tempo. */
import { camelotCompatible, tempoGap } from "./jukebox";

type Song = { id: string; camelot: string; bpm: number };

const NEAR = 0.08; // relative tempo gap, half and double time folded in

/** The ids like `seed`: compatible key and a tempo within 8 %; when fewer than `min`, the nearest fill up (compatible first). */
export function likeThis(seed: Song, songs: readonly Song[], min: number): Set<string> {
  const ranked = songs
    .filter((x) => x.bpm > 0)
    .map((x) => ({ id: x.id, ok: camelotCompatible(seed.camelot, x.camelot), gap: tempoGap(seed.bpm, x.bpm) }))
    .sort((a, b) => Number(b.ok) - Number(a.ok) || a.gap - b.gap);
  return new Set(ranked.filter((x, i) => (x.ok && x.gap <= NEAR) || i < min).map((x) => x.id));
}
