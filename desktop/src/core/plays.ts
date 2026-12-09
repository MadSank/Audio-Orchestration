/** Counting plays: a song counts once it has played 30 s, or half of a short one. Kept per song. */

/** A song counts as played after 30 s, or half its length when that's shorter. */
export function countsAsPlayed(playedS: number, durationS: number): boolean {
  return playedS >= Math.min(30, durationS / 2);
}

/** Counts plays as songs play: `add` the seconds just heard of `key`; it returns the key once,
 *  the moment the song counts as played (countsAsPlayed). A different key starts a new count. */
export class PlayCounter {
  private key: string | null = null;
  private heard = 0;
  private done = false;

  add(key: string, seconds: number, durationS: number): string | null {
    if (key !== this.key) {
      this.key = key;
      this.heard = 0;
      this.done = false;
    }
    this.heard += seconds;
    if (this.done || !countsAsPlayed(this.heard, durationS)) return null;
    this.done = true;
    return key;
  }
}

export function nextPlays(plays: Record<string, number>, key: string): Record<string, number> {
  return { ...plays, [key]: (plays[key] ?? 0) + 1 };
}

/** Most played (Round 4 experiment): the `n` songs played most, most first, ties by key; none played 0 times. */
export function mostPlayed(plays: Record<string, number>, n: number): [string, number][] {
  return Object.entries(plays).filter(([, c]) => c > 0).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).slice(0, n);
}

/** Rarely played (Round 4 experiment): the least played `share` of the songs (never played first), at least `min`. */
export function rarelyPlayed(keys: readonly string[], plays: Record<string, number>, share: number, min: number): Set<string> {
  const n = Math.min(keys.length, Math.max(min, Math.round(keys.length * share)));
  return new Set([...keys].sort((x, y) => (plays[x] ?? 0) - (plays[y] ?? 0)).slice(0, n));
}
