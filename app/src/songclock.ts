/** Where the song is between the player's once-a-second reports. Milliseconds throughout. */
export type SongClock = { pos: number; at: number; playing: boolean };

/** A report came in at `now`; one that says nothing new leaves the clock running as it was.
 *  Play after a pause is news even at the same position: the time spent paused doesn't count. */
export function reported(c: SongClock | null, pos: number, playing: boolean, now: number): SongClock {
  return c && c.pos === pos && c.playing === playing ? c : { pos, at: now, playing };
}

export const positionAt = (c: SongClock, now: number): number => c.pos + (c.playing ? now - c.at : 0);
