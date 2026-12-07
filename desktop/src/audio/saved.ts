/**
 * Values the browser keeps between visits. Anything may be in them (an old version, another page
 * on the same site, a hand edit), so a broken value starts afresh instead of stopping the app.
 */
type Read = { getItem(key: string): string | null };

/** The liked songs (file paths). */
export function readLiked(s: Read = localStorage): Set<string> {
  try {
    const v = JSON.parse(s.getItem("saics.liked") ?? "[]") as unknown;
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}
