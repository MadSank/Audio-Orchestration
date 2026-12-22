/** Where the phone's own reading of songs stands (the native service's `analysis`). */
type Reading = { queue: string[]; current: string | null } | undefined;

/** Songs still to be read on the phone: the ones waiting and the one being read. */
export function leftToRead(a: Reading): number {
  return a ? a.queue.length + (a.current ? 1 : 0) : 0;
}

/** True when a song has been read since `before` songs were left: the library the screens
 *  hold is out of date (its new tempo, key and jumps are in the service's library). */
export function readOne(before: number, a: Reading): boolean {
  return a !== undefined && leftToRead(a) < before;
}
