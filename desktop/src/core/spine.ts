/** How a record's spine looks on the shelf: its colour from the cover, and small, steady differences
 *  from record to record (width, height, wear, a printed band) so the row reads as real sleeves. */

function hash(key: string, seed = 2166136261): number {
  let h = seed;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}
const frac = (key: string, salt: number) => (hash(key, 2166136261 ^ salt) % 10007) / 10006;
const hex = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0");

export interface SpineLook {
  width: number; // × the shelf's spine width
  height: number; // × the shelf's height
  wear: number; // 0..1, how scuffed the edges are
  band: { at: number; size: number } | null; // a printed stripe near the top, as fractions of the height
  shade: number; // −1..1, a little lighter or darker than its colour
}

export function spineLook(key: string): SpineLook {
  const b = frac(key, 7);
  return {
    width: 0.8 + frac(key, 1) * 0.35,
    height: 0.9 + frac(key, 2) * 0.1,
    wear: frac(key, 3),
    band: b < 0.45 ? { at: 0.06 + frac(key, 4) * 0.1, size: 0.015 + frac(key, 5) * 0.03 } : null,
    shade: frac(key, 6) * 2 - 1,
  };
}

/** A cover's main colour (RGBA pixels): the average of its coloured pixels, skipping near-black,
 *  near-white and grey ones unless that's all there is. */
export function coverColour(pixels: Uint8ClampedArray): string {
  let r = 0, g = 0, b = 0, n = 0;
  let ar = 0, ag = 0, ab = 0, an = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const [pr, pg, pb] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    ar += pr; ag += pg; ab += pb; an++;
    const max = Math.max(pr, pg, pb);
    const min = Math.min(pr, pg, pb);
    if (max < 40 || min > 225 || max - min < 28) continue;
    const w = (max - min) / 255; // weight by how coloured it is
    r += pr * w; g += pg * w; b += pb * w; n += w;
  }
  if (n > 0.5) return `#${hex(r / n)}${hex(g / n)}${hex(b / n)}`;
  if (!an) return "#777777";
  // a black-and-white cover: its average grey, kept off pure black and white
  const v = Math.max(38, Math.min(215, (ar + ag + ab) / (3 * an)));
  return `#${hex(v)}${hex(v)}${hex(v)}`;
}
