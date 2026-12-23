import { displayName } from "./names";
// A copy of desktop/src/core/versus.ts (tested there: desktop/src/core/versus.test.ts); keep the two the same.

/**
 * Artist vs Artist: two artists' songs, never two by the same artist in a row. Artists come from
 * the songs' names (library.json has none, and few files carry tags): a suggestion is what comes
 * before " - ", and a side is every song whose name holds the artist's name as whole words.
 */

interface Named {
  file: string;
  group: string;
  title: string;
  groupName: string;
}

const stem = (file: string) => (file.split("/").pop() ?? file).replace(/\.[a-z0-9]{2,4}$/i, "");

/** Lower case, accents and punctuation gone, single spaces: "AC_DC" and "ac/dc" both read "ac dc". */
export function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The song's artist from "Artist - Title", the first of several ("A feat. B", "A x B", "A, B"); "" when the name has none. */
export function artistOf(file: string): string {
  const a = displayName(stem(file)).artist;
  return a.split(/\s*(?:,|&|\bx\b|\bfeat\.?|\bft\.?|\bfeaturing\b|\bwith\b)\s*/i)[0].trim();
}

/** The artists the names give, each with its number of songs (versions count once), most first. */
export function suggestions(tracks: readonly Named[]): { name: string; songs: number }[] {
  const seen = new Set<string>();
  const out = new Map<string, { name: string; songs: number }>();
  for (const t of tracks) {
    const g = t.group || t.file;
    if (seen.has(g)) continue;
    seen.add(g);
    const name = artistOf(t.file);
    const k = norm(name);
    if (!k) continue;
    const s = out.get(k) ?? { name, songs: 0 };
    s.songs++;
    out.set(k, s);
  }
  return [...out.values()].sort((a, b) => b.songs - a.songs || a.name.localeCompare(b.name));
}

const holds = (text: string, who: string) => ` ${text} `.includes(` ${who} `);
const words = (t: Named) => norm([stem(t.file), t.title, t.groupName].join(" "));

/**
 * Each artist's songs: whose name holds the artist's name as whole words. A song holding both is
 * on neither side. Null for an empty name, the same artist twice, or a side with no songs.
 */
export function sides<T extends Named>(tracks: readonly T[], a: string, b: string): { a: T[]; b: T[] } | null {
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb || na === nb) return null;
  const out = { a: [] as T[], b: [] as T[] };
  for (const t of tracks) {
    const w = words(t);
    const inA = holds(w, na);
    const inB = holds(w, nb);
    if (inA && !inB) out.a.push(t);
    else if (inB && !inA) out.b.push(t);
  }
  return out.a.length && out.b.length ? out : null;
}

/**
 * A, B, A, B…, the shorter side going round again until both have played every song once. It
 * always ends on B, so that going round the end of the queue never plays A twice in a row.
 */
export function interleave<T>(a: readonly T[], b: readonly T[]): T[] {
  const out: T[] = [];
  if (!a.length || !b.length) return [...a, ...b];
  const turns = Math.max(a.length, b.length);
  for (let i = 0; i < turns; i++) out.push(a[i % a.length], b[i % b.length]);
  return out;
}

/** Each side's songs that pass `keep` (analysed ones); a side with none keeps all its songs. */
export function perSide<T>(a: readonly T[], b: readonly T[], keep: (t: T) => boolean): { a: T[]; b: T[] } {
  const one = (side: readonly T[]) => {
    const kept = side.filter(keep);
    return kept.length ? kept : [...side];
  };
  return { a: one(a), b: one(b) };
}

/** The turns, led by the side of the song playing (`picked`), with it first; `order` orders one side. */
export function versusQueue<T>(a: readonly T[], b: readonly T[], order: (side: T[], first?: T) => T[], picked?: T): T[] {
  if (picked !== undefined && b.includes(picked)) return interleave(order([...b], picked), order([...a]));
  return interleave(order([...a], picked !== undefined && a.includes(picked) ? picked : undefined), order([...b]));
}

/** For MixWalk.blocked: songs on neither side, and songs by the artist playing now. */
export function versusBlocked(sideOf: (id: string) => "a" | "b" | null, current: () => string | null): (id: string) => boolean {
  return (id) => {
    const s = sideOf(id);
    if (!s) return true;
    const c = current();
    return c != null && sideOf(c) === s;
  };
}

/** How many songs (versions count once) hold `name` as whole words. */
export function songsOf(tracks: readonly Named[], name: string): number {
  const n = norm(name);
  if (!n) return 0;
  return new Set(tracks.filter((t) => holds(words(t), n)).map((t) => t.group || t.file)).size;
}
