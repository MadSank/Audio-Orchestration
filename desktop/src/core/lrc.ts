/**
 * Time-synced lyrics (.lrc), the same rules as the engine's `saics.lyrics.parse_lrc`:
 * `[offset:+ms]` moves every line earlier, a line with several stamps appears once per stamp,
 * a stamp with no text is a break, nothing lands before 0 s.
 */
export interface LrcLine {
  t: number;
  line: string;
}

const STAMP = /^\[(\d+):(\d{1,2})(?:[.:](\d{1,3}))?\]/;
const OFFSET = /^\s*\[offset:\s*([+-]?\d+)\s*\]/im;
/** Enhanced LRC: a stamp before each word, `<00:01.50>`. The line shows without them. */
const WORD_STAMP = /<\d+:\d{1,2}(?:[.:]\d{1,3})?>/g;

export function parseLrc(text: string): LrcLine[] {
  const m = OFFSET.exec(text);
  const shift = m ? Number(m[1]) / 1000 : 0;
  const out: LrcLine[] = [];
  for (const raw of text.split(/\r\n|\r|\n/)) {
    let line = raw.trim();
    const stamps: number[] = [];
    for (let s = STAMP.exec(line); s; s = STAMP.exec(line)) {
      const frac = s[3] ?? "0";
      stamps.push(Number(s[1]) * 60 + Number(s[2]) + Number(frac) / 10 ** frac.length);
      line = line.slice(s[0].length);
    }
    for (const t of stamps) out.push({ t: Math.round(Math.max(0, t - shift) * 1000) / 1000, line: line.replace(WORD_STAMP, "").replace(/\s+/g, " ").trim() });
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

/** The PC wrote these down by listening (`saics lyrics --listen`), so there can be mistakes: the
 *  lyrics say so; partly, when people's words had a verse in another language added. The same
 *  first lines as the engine's `lyrics_by_ear` (BY_EAR, PARTLY). */
export const heardNote = (text: string): string => /^\[by:((?:partly )?heard by SAICS)\]/.exec(text)?.[1] ?? "";

/** The three forms a song's lyrics can come in: as sung, in Latin letters, in English. */
export type LyricKind = "orig" | "roman" | "en";
export type LyricMode = LyricKind | "off";
export const LYRIC_KINDS: readonly LyricKind[] = ["orig", "roman", "en"];

/** The file under `.saics/lyrics/` that holds one form of a song's lyrics. */
export function lyricFile(trackId: string, kind: LyricKind): string {
  return kind === "orig" ? `${trackId}.lrc` : `${trackId}.${kind}.lrc`;
}

/** The toggle: Original, Romanised, English, off, round again, skipping forms the song lacks. */
export function nextMode(mode: LyricMode, have: ReadonlySet<LyricKind>): LyricMode {
  const order: LyricMode[] = ["orig", "roman", "en", "off"];
  let i = order.indexOf(mode);
  for (let n = 0; n < order.length; n++) {
    i = (i + 1) % order.length;
    const m = order[i];
    if (m === "off" || have.has(m)) return m;
  }
  return "off";
}

export function modeLabel(mode: LyricMode): string {
  return mode === "roman" ? "Romanised" : mode === "en" ? "English" : "Lyrics";
}
