/** The song's own ruler: its bars and seconds, for the line you seek on (Now Playing). */
const NO_BARS_S = 2; // a song with no analysis counts as if its bars were 2 s long

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Fractional bar at `s` seconds. */
export function barFrac(bars: number[] | null, s: number): number {
  if (!bars || bars.length < 2) return s / NO_BARS_S;
  let lo = 0;
  let hi = bars.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (bars[mid] <= s) lo = mid;
    else hi = mid - 1;
  }
  return lo + (s - bars[lo]) / Math.max(0.01, bars[lo + 1] - bars[lo]);
}

/** Seconds at fractional bar `b`. */
export function secondsAt(bars: number[] | null, b: number): number {
  if (!bars || bars.length < 2) return b * NO_BARS_S;
  const i = clamp(Math.floor(b), 0, bars.length - 2);
  return bars[i] + (b - i) * (bars[i + 1] - bars[i]);
}

export const totalBars = (bars: number[] | null, duration: number) => (bars && bars.length > 1 ? bars.length - 1 : duration / NO_BARS_S);

/** `n` whole bars on (or back) from `s` seconds, kept inside the song. */
export function barsOn(bars: number[] | null, duration: number, s: number, n: number): number {
  const to = clamp(Math.round(barFrac(bars, s)) + n, 0, Math.max(0, totalBars(bars, duration) - 1));
  return Math.max(0, secondsAt(bars, to));
}

/** How the line gets to its place: at once in another song (or a new length), a swing after a jump, or on with the music. */
export function lineMove(was: { key: string; length: number }, is: { key: string; length: number }, off: number): "set" | "swing" | "run" {
  if (was.key !== is.key || was.length !== is.length) return "set";
  return Math.abs(off) > 0.8 ? "swing" : "run";
}

/** A seek the player hasn't caught up with yet. Paused, it makes the seek when play resumes. */
export type Waiting = { pos: number; t: number; key: string };
export function stillWaiting(w: Waiting, is: { pos: number; key: string; playing: boolean }, now: number): boolean {
  return w.key === is.key && Math.abs(is.pos - w.pos) >= 1.5 && !(is.playing && now - w.t > 4000);
}

/** Seconds as 3:07. */
export function clock(s: number): string {
  const t = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}
