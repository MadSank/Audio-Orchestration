/** A song picked by hand starts an Infinite Ride: it plays first, then the ride without its other versions. */
export function pickedFirst<T extends { file: string; group: string }>(queue: readonly T[], picked: T): T[] {
  const key = (x: T) => x.group || x.file;
  return [picked, ...queue.filter((x) => key(x) !== key(picked))];
}
