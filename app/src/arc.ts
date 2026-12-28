// The Tempo arc's time on the playing screen; the PC app's copy is in desktop/src/core/arc.ts.

/** How far along it is, in words: "12 of 30 min". Past its length it plays on at the calm end. */
export function arcTime(playedS: number, minutes: number): string {
  return playedS >= minutes * 60 ? `${minutes} min done, still calm` : `${Math.floor(playedS / 60)} of ${minutes} min`;
}
