/**
 * Layouts are drawn for a 390-wide screen and scaled to the phone. They need about 690 of height, so
 * a wide, low screen (a tablet on its side, a split screen) goes by its height instead.
 */
export function scaleFor(width: number, height: number): number {
  return Math.max(0.6, Math.min(width / 390, height / 690));
}

/** The Stations dial's centre: about the middle, but low enough on a short phone that its tick marks clear the heading. */
export function dialCentre(height: number, k: number, headingBottom: number): number {
  const reach = Math.sqrt((320 * k) ** 2 - (120 * k + 24) ** 2); // rim and ticks above the centre, at the text's left edge
  return Math.max(Math.round(height * 0.51), Math.ceil(headingBottom + reach));
}
