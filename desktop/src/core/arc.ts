/**
 * Tempo arc (Round 4 experiment): a ride that starts calm, builds to a peak and winds down. The
 * station's walk keeps its portals; only its pool follows the arc, as a window of tempos.
 */

const RISE = 0.4; // the climb takes the first 40 % of the length
const HOLD = 0.7; // the peak holds to 70 %, then the wind-down

/** The target tempo `t` seconds into a ride of `total` seconds, between `lo` and `hi` BPM. */
export function arcBpm(t: number, total: number, lo: number, hi: number): number {
  const f = total > 0 ? Math.min(1, Math.max(0, t / total)) : 1;
  if (f <= RISE) return lo + ((hi - lo) * f) / RISE;
  if (f <= HOLD) return hi;
  return hi - ((hi - lo) * (f - HOLD)) / (1 - HOLD);
}

/** How far a song's tempo is from `target`, half and double time counting as the same pace. */
function gap(bpm: number, target: number): number {
  return Math.min(Math.abs(bpm - target), Math.abs(bpm * 2 - target), Math.abs(bpm / 2 - target));
}

const NEAR = 6; // BPM: everything this close joins, past the minimum

/** The ids of the songs nearest `target`: at least `min` (when there are), and all within NEAR. Songs with no tempo are left out. */
export function arcPool(songs: readonly { id: string; bpm: number }[], target: number, min: number): Set<string> {
  const ranked = songs.filter((s) => s.bpm > 0).map((s) => ({ id: s.id, d: gap(s.bpm, target) })).sort((a, b) => a.d - b.d);
  return new Set(ranked.filter((s, i) => i < min || s.d <= NEAR).map((s) => s.id));
}

/** How far along it is, in words: "12 of 30 min". Past its length it plays on at the calm end. */
export function arcTime(playedS: number, minutes: number): string {
  return playedS >= minutes * 60 ? `${minutes} min done, still calm` : `${Math.floor(playedS / 60)} of ${minutes} min`;
}
