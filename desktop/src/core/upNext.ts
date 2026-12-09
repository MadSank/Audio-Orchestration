/** Play next (Round 4 experiment): a song picked to come right after the one playing. */

/**
 * The queue with `t` right after `index` (the song playing) and the `waiting` picks already after it;
 * a song already queued moves up rather than playing twice.
 */
export function insertNext<T extends { file: string }>(queue: readonly T[], index: number, t: T, waiting = 0): T[] {
  if (queue[index]?.file === t.file) return [...queue];
  let at = index;
  const rest: T[] = [];
  queue.forEach((x, i) => {
    if (x.file === t.file) {
      if (i < index) at--;
    } else rest.push(x);
  });
  const pos = Math.min(rest.length, at + 1 + waiting);
  return [...rest.slice(0, pos), t, ...rest.slice(pos)];
}
