import { widths } from "./fontWidths.ts";

/** A title's line: which cut of Archivo, how large. */
export type Fitted = { text: string; face: Face; size: number };
export type Face = keyof typeof widths;

const WIDE_FIRST: Face[] = ["Archivo-W125", "Archivo-W112", "Archivo-W100", "Archivo-W88", "Archivo-W75", "Archivo-W62"];
const LARGE = 46; // widen the letters only while they still stand this tall
const LEAST = 38; // smaller than this, another line is better
const SNUG = 0.985;

/** The width of a line at size 1. Letters the font lacks come from the phone's own: a safe guess. */
export function lineWidth(text: string, face: Face): number {
  let w = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    w += c >= 32 && c < 127 ? widths[face][c - 32] / 1000 : c < 0x250 ? 0.72 : c >= 0x2e80 ? 1 : 0.85;
  }
  return w;
}

const LATIN = 1.1;

/** A line's height at size 1: scripts with marks above and below their letters need more than Latin does. */
export function leading(text: string): number {
  let h = LATIN;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c < 0x250 || (c >= 0x2000 && c < 0x2e80)) continue; // Latin, and marks, arrows and symbols
    h = Math.max(h, c >= 0x2e80 || (c >= 0x370 && c < 0x530) ? 1.25 : 1.5); // Chinese, Japanese, Korean, Greek, Cyrillic; the rest
  }
  return h;
}

/** Written without spaces between words (Japanese, Chinese): a line may end after any letter. */
const NO_SPACES = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\u{20000}-\u{3ffff}]/u;
const NOT_FIRST = /[、。，．・：；！？!?,.)\]」』】）〉》〕ー々ぁぃぅぇぉっゃゅょァィゥェォッャュョ～…]/;
const NOT_LAST = /[「『【（〈《〔([]/;

/** What a title can be broken into; a space stays at the end of the piece before it. */
function pieces(title: string): string[] {
  const out: string[] = [];
  let last = "";
  for (const ch of title.replace(/\s+/g, " ")) {
    const here = last === " " || ((NO_SPACES.test(ch) || NO_SPACES.test(last)) && ch !== " " && !NOT_FIRST.test(ch) && !NOT_LAST.test(last));
    if (!out.length || here) out.push(ch);
    else out[out.length - 1] += ch;
    last = ch;
  }
  return out;
}

/**
 * A title set like a poster: every line fills the width, wide letters for a short one and narrow
 * letters for a long one, over up to three lines. `most`: the largest size; `room`: the height.
 */
export function fitTitle(title: string, width: number, most: number, room = Infinity): Fitted[] {
  const words = pieces(title.trim());
  if (!words.length) return [];
  let best: Fitted[] = [];
  for (let n = 1; n <= Math.min(3, words.length); n++) {
    best = split(words, n).map((text) => line(text, width, most));
    if (best.every((l) => l.size >= LEAST)) break;
  }
  const tall = best.reduce((h, l) => h + (l.size * leading(l.text)) / LATIN, 0);
  return tall > room ? best.map((l) => ({ ...l, size: (l.size * room) / tall })) : best;
}

/** One line that fills the width: the widest letters that still stand tall. */
export function line(text: string, width: number, most: number): Fitted {
  const size = (f: Face) => (width * SNUG) / Math.max(0.1, lineWidth(text, f));
  const face = WIDE_FIRST.find((f) => size(f) >= LARGE) ?? "Archivo-W62";
  return { text, face, size: Math.min(most, size(face)) };
}

/** The words over n lines, as even as they go. */
function split(words: string[], n: number): string[] {
  if (n === 1) return [words.join("").trim()];
  let best: string[] = [];
  let worst = Infinity;
  for (let i = 1; i <= words.length - n + 1; i++) {
    const rest = split(words.slice(i), n - 1);
    const lines = [words.slice(0, i).join("").trim(), ...rest];
    const widest = Math.max(...lines.map((l) => lineWidth(l, "Archivo-W62")));
    if (widest < worst) {
      worst = widest;
      best = lines;
    }
  }
  return best;
}
