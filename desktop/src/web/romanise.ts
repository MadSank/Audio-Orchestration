/**
 * Romanised lyrics without Gemini: the PC's rule-based backup (engine/saics/lyrics_extras.py
 * rules_backup) for Hindi and Telugu, letter by letter in the casual spelling fans use. Japanese
 * needs a reading dictionary, so it is left to Gemini. Checked against
 * engine/tests/golden/romanise_web.json. app/src/romanise.ts is a copy (app/tools/romanise.test.mjs).
 */

const RANGES: Record<string, [number, number][]> = {
  deva: [[0x0900, 0x097f]],
  telu: [[0x0c00, 0x0c7f]],
  ja: [[0x3040, 0x30ff], [0x4e00, 0x9fff]],
};
export const LANG_OF_SCRIPT: Record<string, "hi" | "te" | "ja"> = { deva: "hi", telu: "te", ja: "ja" };
const NATIVE_SHARE = 0.2;

/** "deva", "telu" or "ja" when that script has ≥ 20% of the letters, else "latin" (or "none"). */
export function scriptOf(text: string): string {
  const counts: Record<string, number> = { deva: 0, telu: 0, ja: 0, latin: 0 };
  for (const ch of text) {
    if (/[a-zA-Z]/.test(ch)) {
      counts.latin++;
      continue;
    }
    const o = ch.codePointAt(0)!;
    for (const [name, ranges] of Object.entries(RANGES)) {
      if (ranges.some(([lo, hi]) => lo <= o && o <= hi)) {
        counts[name]++;
        break;
      }
    }
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (!total) return "none";
  let native = "deva";
  for (const k of ["deva", "telu", "ja"]) if (counts[k] > counts[native]) native = k;
  return counts[native] >= NATIVE_SHARE * total ? native : "latin";
}

const table = (letters: string, spellings: string): Record<string, string> => {
  const l = [...letters];
  const s = spellings.split(" ");
  if (l.length !== s.length) throw new Error("table length");
  return Object.fromEntries(l.map((c, i) => [c, s[i]]));
};

const CONS: Record<string, string> = {
  ...table("कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह", "k kh g gh n ch chh j jh n t th d dh n t th d dh n p ph b bh m y r l v sh sh s h"),
  ...table("కఖగఘఙచఛజఝఞటఠడఢణతథదధనపఫబభమయరఱలళవశషసహ", "k kh g gh n ch chh j jh n t th d dh n t th d dh n p ph b bh m y r r l l v sh sh s h"),
  // letters with the nukta built in (U+0958..095F)
  ...table(String.fromCodePoint(...Array.from({ length: 8 }, (_, i) => 0x958 + i)), "q kh gh z d rh f y"),
};
const NUKTA: Record<string, string> = { "क": "q", "ख": "kh", "ग": "gh", "ज": "z", "ड": "d", "ढ": "rh", "फ": "f", "य": "y" };
const VOWELS = { ...table("अआइईउऊऋएऐओऔ", "a aa i ee u oo ri e ai o au"), ...table("అఆఇఈఉఊఋఎఏఐఒఓఔ", "a aa i ee u oo ru e e ai o o au") };
const SIGNS = { ...table("ािीुूृेैोौ", "aa i ee u oo ri e ai o au"), ...table("ాిీుూృెేైొోౌ", "aa i ee u oo ru e e ai o o au") };
const NASAL = new Set([..."ंँం"]);
const VIRAMA = new Set([..."्్"]);
const NUKTA_SIGN = "़";
const VISARGA = new Set([..."ःః"]);
const DANDA: Record<string, string> = { "।": ".", "॥": "." };

interface Unit { c: string; v: string | null; coda: string; raw?: boolean }

function units(word: string): Unit[] {
  const out: Unit[] = [];
  const chars = [...word];
  chars.forEach((ch, i) => {
    const last = out[out.length - 1];
    if (ch in CONS) {
      const nukta = chars[i + 1] === NUKTA_SIGN;
      out.push({ c: nukta ? (NUKTA[ch] ?? CONS[ch]) : CONS[ch], v: null, coda: "" });
    } else if (ch === NUKTA_SIGN) {
      /* folded into the consonant */
    } else if (ch in SIGNS && last && last.c) last.v = SIGNS[ch];
    else if (VIRAMA.has(ch) && last) last.v = "";
    else if ((NASAL.has(ch) || VISARGA.has(ch)) && last) last.coda += NASAL.has(ch) ? "n" : "h";
    else if (ch in VOWELS) out.push({ c: "", v: VOWELS[ch as keyof typeof VOWELS], coda: "" });
    else out.push({ c: "", v: DANDA[ch] ?? ch, coda: "", raw: true });
  });
  return out;
}

function hindiWord(us: Unit[]): string {
  const letters = us.map((u, i) => (u.raw ? -1 : i)).filter((i) => i >= 0);
  // Which inherent a's are silent, from the end back (dil; rakhna, tujhse; but kaajal).
  for (let n = letters.length - 1; n >= 0; n--) {
    const u = us[letters[n]];
    if (!u.c || u.v !== null) continue;
    if (n === letters.length - 1) {
      u.v = n ? "" : null; // alone, it keeps its a (na)
      continue;
    }
    const prev = n ? us[letters[n - 1]] : null;
    const nxt = us[letters[n + 1]];
    if (prev && prev.v !== "" && !prev.coda && nxt.c && nxt.v !== "") u.v = "";
  }
  const end = letters.length ? letters[letters.length - 1] : -1;
  return us
    .map((u, n) => {
      if (u.raw) return u.v!;
      let v = u.v === null ? "a" : u.v;
      let coda = u.coda;
      const nxt = us[n + 1];
      if (coda === "n" && nxt && (nxt.c === "n" || nxt.c === "m")) coda = ""; // maine
      if (n === end) {
        if (coda === "n" && v === "e") v = "ei"; // mein
        else if (v === "ee") v = "i"; // meri, nahin
        else if (v === "oo" && !coda) v = "u"; // tu
        else if (v === "aa") v = "a"; // tera, hua
      }
      if (!u.c && v === "oo" && n && us[n - 1].v) v = "u"; // jaaun
      return u.c + v + coda;
    })
    .join("");
}

/** One line of Hindi or Telugu in English letters. */
export function indicToLatin(line: string, lang: "hi" | "te"): string {
  return line
    .split(" ")
    .map((w) => {
      const us = units(w);
      if (lang === "hi") return hindiWord(us);
      // Telugu keeps every a; a long a at the end is written short (vaaluga)
      return us.map((u) => u.c + (u.v === null ? "a" : u.v) + u.coda).join("").replace(/aa(?=[^a-z]*$)/, "a");
    })
    .join(" ");
}

/** A song's lyrics in English letters, for Hindi and Telugu; null for the others. */
export function romanLines<T extends { line: string }>(lines: T[]): T[] | null {
  const lang = LANG_OF_SCRIPT[scriptOf(lines.map((l) => l.line).join("\n"))];
  if (lang !== "hi" && lang !== "te") return null;
  return lines.map((l) => (/^[\x20-\x7e]*$/.test(l.line) ? l : { ...l, line: indicToLatin(l.line, lang) }));
}
