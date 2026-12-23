/** Just played (Round 4 experiment): the last songs heard, newest first, for "what was that song?". */

export type Heard = { file: string; at: number }; // the version heard, and when (epoch ms)

const MAX = 20;

/** The list with `h` at the front: a song heard again moves up, and the list keeps the newest MAX. */
export function heard(list: readonly Heard[], h: Heard): Heard[] {
  return [h, ...list.filter((x) => x.file !== h.file)].slice(0, MAX);
}

/** The saved list; anything broken or foreign reads as nothing. */
export function readHeard(saved: string | null): Heard[] {
  try {
    const v: unknown = JSON.parse(saved ?? "[]");
    if (!Array.isArray(v)) return [];
    return v.filter((x): x is Heard => !!x && typeof x.file === "string" && typeof x.at === "number").map((x) => ({ file: x.file, at: x.at }));
  } catch {
    return [];
  }
}
