/**
 * Layouts are drawn for a 390-wide screen and scaled to the phone. They need about 690 of height, so
 * a wide, low screen (a tablet on its side, a split screen) goes by its height instead.
 */
export function scaleFor(width: number, height: number): number {
  return Math.max(0.6, Math.min(width / 390, height / 690));
}
