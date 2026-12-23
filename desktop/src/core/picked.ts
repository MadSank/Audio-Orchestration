/** A song picked by hand starts an Infinite Ride: it plays first, then the ride without its other versions. */
export function pickedFirst<T extends { file: string; group: string }>(queue: readonly T[], picked: T): T[] {
  const key = (x: T) => x.group || x.file;
  return [picked, ...queue.filter((x) => key(x) !== key(picked))];
}

type Version = { file: string; group: string; version: string };

/**
 * Shuffle off ("In order"): the crate's song groups in order, each as its original (else its first
 * version), starting from the picked song's group with the version picked, then round to the start.
 */
export function inOrder<T extends Version>(groups: readonly { versions: readonly T[] }[], picked?: T): T[] {
  const main = (vs: readonly T[]) => vs.find((v) => v.version === "original") ?? vs[0];
  const key = (x: T) => x.group || x.file;
  const i = picked ? groups.findIndex((g) => g.versions.some((v) => key(v) === key(picked))) : 0;
  const turned = i > 0 ? [...groups.slice(i), ...groups.slice(0, i)] : groups;
  const songs = turned.filter((g) => g.versions.length).map((g) => main(g.versions));
  if (!picked) return songs;
  const rest = songs.filter((x) => key(x) !== key(picked));
  return [picked, ...rest];
}

/** Where `item` comes next in a queue that loops, from `from` on (a queue may hold a song twice: Artist vs Artist). -1: not in it. */
export function placeOf<T>(queue: readonly T[], from: number, item: T): number {
  const n = queue.length;
  for (let k = 0; k < n; k++) {
    const i = (((from + k) % n) + n) % n;
    if (queue[i] === item) return i;
  }
  return -1;
}
