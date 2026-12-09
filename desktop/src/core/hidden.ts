/** Not again (Round 4 experiment): songs hidden from every station and the walk, by song (all its versions). */

/** A song's key: its group, so that hiding one version hides them all; the file for a song alone. */
export const songKey = (t: { file: string; group: string }): string => t.group || t.file;

/** The pool without hidden songs; when that would leave nothing, the pool as it is (a station never goes silent). */
export function notAgain<T extends { file: string; group: string }>(pool: readonly T[], hidden: ReadonlySet<string>): T[] {
  if (!hidden.size) return [...pool];
  const kept = pool.filter((t) => !hidden.has(songKey(t)));
  return kept.length ? kept : [...pool];
}

export function readHidden(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem("saics.notAgain") ?? "[]");
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export const saveHidden = (h: ReadonlySet<string>): void => localStorage.setItem("saics.notAgain", JSON.stringify([...h]));
