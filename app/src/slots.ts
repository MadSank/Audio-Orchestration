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
