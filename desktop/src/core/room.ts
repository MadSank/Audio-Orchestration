/** The listening room's pure logic: fitting the room picture to the window, counting plays,
 *  choosing the shelf, finding covers, filling the cubby wall, and the tonearm's angle. */

export interface Fit {
  scale: number;
  offX: number;
  offY: number;
}

/** Cover the view with the picture (like CSS `object-fit: cover`), keeping `anchorX` as near the
 *  middle as the crop allows, centred vertically. */
export function fitCover(viewW: number, viewH: number, imgW: number, imgH: number, anchorX: number): Fit {
  const scale = Math.max(viewW / imgW, viewH / imgH);
  const w = imgW * scale;
  const h = imgH * scale;
  const offX = Math.min(0, Math.max(viewW - w, viewW / 2 - anchorX * w));
  return { scale, offX, offY: (viewH - h) / 2 };
}

/** A point given in picture fractions, in view pixels. */
export function toScreen(fit: Fit, imgW: number, imgH: number, fx: number, fy: number): { x: number; y: number } {
  return { x: fit.offX + fx * imgW * fit.scale, y: fit.offY + fy * imgH * fit.scale };
}

/** A song counts as played after 30 s, or half its length when that's shorter. */
export function countsAsPlayed(playedS: number, durationS: number): boolean {
  return playedS >= Math.min(30, durationS / 2);
}

/** The shelf: most played first (ties by key), then liked, then the queue, then the rest; each once. */
export function shelfPicks(groups: string[], plays: Record<string, number>, liked: Set<string>, queue: string[], n: number): string[] {
  const all = new Set(groups);
  const played = groups.filter((g) => (plays[g] ?? 0) > 0).sort((a, b) => plays[b] - plays[a] || (a < b ? -1 : a > b ? 1 : 0));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const g of [...played, ...groups.filter((g) => liked.has(g)), ...queue.filter((g) => all.has(g)), ...groups]) {
    if (out.length >= n) break;
    if (!seen.has(g)) {
      seen.add(g);
      out.push(g);
    }
  }
  return out;
}

/** `.saics/covers/index.json` -> trackId -> cover file (songs with no cover left out). */
export function parseCoverIndex(text: string | null): Map<string, string> {
  const out = new Map<string, string>();
  if (!text) return out;
  try {
    for (const [id, e] of Object.entries(JSON.parse(text) as Record<string, { file?: string | null }>)) if (e?.file) out.set(id, e.file);
  } catch {
    /* a half-written index: no covers yet */
  }
  return out;
}

/** A track's cover: its own, else any version's in the same group. */
export function coverFileFor(t: { id: string; group: string }, tracks: { id: string; group: string }[], index: Map<string, string>): string | null {
  const own = t.id ? index.get(t.id) : undefined;
  if (own) return own;
  if (!t.group) return null;
  for (const o of tracks) if (o.group === t.group && o.id && index.has(o.id)) return index.get(o.id)!;
  return null;
}

/** Fill cubbies in order, each up to its cap; `cost` is how much room a key takes (a face-out
 *  record takes several spines' worth). Keys that don't fit anywhere are left out. */
export function fillCubbies(keys: string[], caps: number[], cost: (k: string) => number = () => 1): string[][] {
  const out: string[][] = caps.map(() => []);
  let cell = 0;
  let used = 0;
  for (const k of keys) {
    const c = cost(k);
    while (cell < caps.length && used + c > caps[cell]) {
      cell++;
      used = 0;
    }
    if (cell >= caps.length) break;
    out[cell].push(k);
    used += c;
  }
  return out;
}

/** The tonearm in degrees: 0 at the outer groove, 22 at the label; lifted a little when paused. */
export function armAngle(progress: number, lifted: boolean): number {
  return 22 * Math.max(0, Math.min(1, progress)) + (lifted ? -6 : 0);
}

/** Sleeve and label colours for songs without a cover: the app's vermilion and cyan with a few
 *  quieter inks that sit well on the daylight wall. */
export const SLEEVES = ["#E8452A", "#6FD3FF", "#1B1A18", "#C9A227", "#2F5D50", "#8C4A6B", "#3E5C8A", "#D98E5F"];

export function sleeveColour(key: string): string {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return SLEEVES[(h >>> 0) % SLEEVES.length];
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
