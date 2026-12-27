/** Jukebox slots: where a pinned song may go. Pinned songs need a song between them, and a
 * slot that has already played can't take a pin. Kept free of imports so tools/slots.test.mjs
 * runs it under plain Node. */

export type Pin = { uri: string; slot: number };

const fits = (slot: number, others: Set<number>, min: number) =>
  slot >= min && !others.has(slot) && !others.has(slot - 1) && !others.has(slot + 1);

/** Move [uri] to slot [want], or to the nearest slot that works (the later one on a tie).
 * [min] is the first slot that can still take a pin. Bad input leaves the pins as they are. */
export function placePin(pins: Pin[], uri: string, want: number, min: number): { pins: Pin[]; slot: number; exact: boolean } {
  const me = pins.find((p) => p.uri === uri);
  if (!me) return { pins, slot: 0, exact: false };
  const lo = Math.max(1, min);
  if (!Number.isFinite(want) || want < 1) return { pins, slot: me.slot, exact: false };
  const target = Math.min(Math.round(want), 999);
  const others = new Set(pins.filter((p) => p.uri !== uri).map((p) => p.slot));
  let slot = target;
  for (let d = 0; d < 2000; d++) {
    if (fits(target + d, others, lo)) { slot = target + d; break; }
    if (d > 0 && fits(target - d, others, lo)) { slot = target - d; break; }
  }
  const next = pins.map((p) => (p.uri === uri ? { ...p, slot } : p)).sort((a, b) => a.slot - b.slot);
  return { pins: next, slot, exact: slot === target };
}

export type Include = { uri: string; from: number; to: number };

const width = (songs: number) => Math.max(8, 2 * songs);

/** Include [uri] anywhere in the slots from [from]. Included songs share one stretch, twice as long
 * as there are songs, so any order fits; a range typed by hand stays as it is. */
export function includeAnywhere(list: Include[], uri: string, from: number): Include[] {
  if (list.some((x) => x.uri === uri)) return list;
  const to = from + width(list.length + 1) - 1;
  const shared = (x: Include) => x.to - x.from + 1 === width(list.length);
  return [...list.map((x) => (shared(x) ? { ...x, from, to } : x)), { uri, from, to }];
}

/** Whether Start (or, during a ride, Re-plan) can be pressed. A ride can always be planned again: after a
 * refused plan too, and once its last pinned song is unpinned. [asked]: songs pinned or included. */
export const canStart = (s: { playing: boolean; error: string | null; asked: number }): boolean =>
  s.playing || (!s.error && s.asked > 0);

/** The pins [rows] don't show: refused ones, and during a ride those waiting for Re-plan. Slots up to [after] have
 * played. [idOf]: a song's analysis id (two copies of a song share one). */
export const unshown = (pins: Pin[], rows: Row[], idOf: (uri: string) => string | undefined, after: number): Pin[] =>
  pins.filter((p) => p.slot > after && !rows.some((r) => r.pinned && r.slot === p.slot && r.trackId === idOf(p.uri)));

/** Whether [row]'s song is pinned now: during a ride the rows keep the old plan until Re-plan. */
export const stillPinned = (pins: Pin[], row: Row, idOf: (uri: string) => string | undefined): boolean =>
  row.pinned && pins.some((p) => idOf(p.uri) === row.trackId);

type Row = { slot: number; trackId: string; pinned: boolean };

/** More than half of the slots that could have changed kept their song. */
export function tooAlike(before: Row[], after: Row[]): boolean {
  const had = new Map(before.map((r) => [r.slot, r.trackId]));
  const free = after.filter((r) => !r.pinned);
  return free.filter((r) => had.get(r.slot) === r.trackId).length > free.length / 2;
}
