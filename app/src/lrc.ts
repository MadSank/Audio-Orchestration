/**
 * Time-synced lyrics (.lrc), the same rules as the engine's `saics.lyrics.parse_lrc` and desktop/src/core/lrc.ts:
 * `[offset:+ms]` moves every line earlier, a line with several stamps appears once per stamp,
 * a stamp with no text is a break, nothing lands before 0 s.
 */
export interface LrcLine {
  t: number;
  line: string;
}

const STAMP = /^\[(\d+):(\d{1,2})(?:[.:](\d{1,3}))?\]/;
const OFFSET = /^\s*\[offset:\s*([+-]?\d+)\s*\]/im;

export function parseLrc(text: string): LrcLine[] {
  const m = OFFSET.exec(text);
  const shift = m ? Number(m[1]) / 1000 : 0;
  const out: LrcLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    const stamps: number[] = [];
    for (let s = STAMP.exec(line); s; s = STAMP.exec(line)) {
      const frac = s[3] ?? "0";
      stamps.push(Number(s[1]) * 60 + Number(s[2]) + Number(frac) / 10 ** frac.length);
      line = line.slice(s[0].length);
    }
    for (const t of stamps) out.push({ t: Math.round(Math.max(0, t - shift) * 1000) / 1000, line: line.trim() });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** The line showing at `seconds`: the last one that has started, -1 before the first. Worked out
 *  from the position every time, so jumps and seeks backwards need nothing special. */
export function lineAt(lines: LrcLine[], seconds: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= seconds) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}
