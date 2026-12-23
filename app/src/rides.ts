/** Seconds as m:ss. */
export function clock(s: number): string {
  const t = Math.floor(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

const hhmm = (at: number) => {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** "18:02 TO 19:10 · 12 SONGS · 31 JUMPS · 9 MIXES" for a ride's rows, oldest first. */
export function songsAndJumps(rows: { kind: string; at: number }[]): string {
  const n = (kind: string, one: string, many: string) => {
    const c = rows.filter((r) => r.kind === kind).length;
    return `${c} ${c === 1 ? one : many}`;
  };
  const span = `${hhmm(rows[0].at)} TO ${hhmm(rows[rows.length - 1].at)}`;
  return [span, n("song", "SONG", "SONGS"), n("jump", "JUMP", "JUMPS"), n("mix", "MIX", "MIXES")].join(" · ");
}

type Jump = { kind: string; uri: string; from: number; to: number };
const NEAR_S = 0.4; // as JumpBans in RideLog.kt

/** The stopped jumps that aren't in this ride's list: from earlier rides, or before Clear. */
export function stoppedEarlier<T extends Jump>(ride: Jump[], stopped: T[]): T[] {
  return stopped.filter((s) => !ride.some((r) =>
    r.kind === "jump" && r.uri === s.uri && Math.abs(r.from - s.from) < NEAR_S && Math.abs(r.to - s.to) < NEAR_S));
}
