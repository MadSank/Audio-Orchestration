/**
 * Layouts are drawn for a 390-wide screen and scaled to the phone. They need about 690 of height, so
 * a wide, low screen (a tablet on its side, a split screen) goes by its height instead.
 */
export function scaleFor(width: number, height: number): number {
  return Math.max(0.6, Math.min(width / 390, height / 690));
}

/** The Stations dial's own scale: k, or less on a short phone, so that its tick marks clear the heading. */
export function dialScale(centre: number, k: number, headingBottom: number): number {
  // At the text's left edge (24) the ticks rise sqrt((320 s)^2 - (120 s + 24)^2) above the centre: solved for s.
  const room = Math.max(60, centre - headingBottom);
  return Math.min(k, (5760 + Math.sqrt(5760 ** 2 + 4 * 88000 * (576 + room ** 2))) / (2 * 88000));
}

/** The Versions record's size: 470 as designed, less on a short phone, to clear the hint and words under it (88 high). */
export function recordSize(k: number, height: number, top: number, bottomInset: number): number {
  return Math.max(200, Math.min(470 * k, height - top - bottomInset - 12 - 88));
}
