// Copied from app/src/names.ts (the phone app): keep the two in step.
/**
 * Display names from file names (bundles carry no tags). Removes downloader noise and splits
 * "Artist - Title" when that's what the name looks like.
 */
/** Speed's word: "Speed" at Normal, else its name; the amount follows the song's tempo and isn't shown, as on the phone. */
export function speedLabel(s: { name: string }): string {
  return s.name === "Normal" ? "Speed" : s.name;
}

export function displayName(raw: string): { title: string; artist: string } {
  let s = raw
    .replace(/_/g, " ")
    .replace(/\s*\((getmp3\.pro|[a-z0-9-]+\.(com|net|to|io|me))\)/gi, "")
    .replace(/^(y2(meta\.app|mate\.is|mate\.com)|x2mate\.com|yt1s\.com|yt5s\.io|onlymp3\.to)\s*-?\s*/i, "")
    .replace(/\s*\(\d+\s*kbps\)/gi, "")
    .replace(/\s*\[[A-Za-z0-9_-]{11}\]/g, "") // YouTube id
    .replace(/\s*[([](official\s*(music\s*)?(video|audio|lyric video)|lyrics?|audio|hd|4k)[)\]]/gi, "")
    .trim();
  s = s.replace(/\s+/g, " ");
  const m = s.match(/^(.{2,40}?)\s+-\s+(.+)$/);
  if (!m) return { title: s, artist: "" };
  // "Song - Official Lyric Video": what follows the dash is only a label, not the title.
  if (/^(official|lyrics?|audio|visuali[sz]er|music video|video|full version)\b/i.test(m[2])) return { title: m[1], artist: "" };
  return { artist: m[1], title: m[2] };
}

/** "slowed+reverb" -> "Slowed + reverb" (design: version labels start with a capital). */
export function versionLabel(v: string): string {
  const s = v.replace(/\+/g, " + ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The artist line, unless the song's name already starts with it. */
export function artistLine(name: string, artist: string): string {
  const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return artist && !norm(name).startsWith(norm(artist).slice(0, 10)) ? artist : "";
}

/** For searching: lower case, with accents and punctuation out, so "ecole" finds "École" (as Crate.tsx on the phone). */
const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The song search (crate, Plan): every word, in any order, in the group's name or a version's title, file or label. */
export function matchesSearch(group: { name: string; versions: { title: string; file: string; version?: string }[] }, query: string): boolean {
  const words = fold(query).split(" ").filter(Boolean);
  if (!words.length) return true;
  const text = fold([group.name, ...group.versions.flatMap((v) => [v.title, v.version ?? "", v.file])].join(" "));
  return words.every((w) => text.includes(w));
}

/** The version a song's row stands for: the original, or one that has been read when the original hasn't. */
export function mainVersion<V extends { version: string; id: string }>(g: { versions: V[] }): V {
  const original = (v: V) => v.version === "original";
  return g.versions.find((v) => original(v) && v.id) ?? g.versions.find((v) => v.id) ?? g.versions.find(original) ?? g.versions[0];
}

/** Whether the Jukebox's Start (or, during a ride, Re-plan) can be pressed (app/src/slots.ts has the same). A ride can
 *  always be planned again: after a refused plan too, and with nothing pinned. */
export const canStart = (s: { playing: boolean; error: string | null; asked: number }): boolean =>
  s.playing || (!s.error && s.asked > 0);

/** The pins (slot, file) the plan's rows don't show: refused ones, and during a ride those waiting for Re-plan. Slots up
 *  to `after` have played (app/src/slots.ts has the same). */
export const unshownPins = (
  pins: Map<number, string>, rows: { slot: number; track: string; pinned: boolean }[], idOf: (file: string) => string | undefined, after: number,
): [number, string][] =>
  [...pins].filter(([slot, file]) => slot > after && !rows.some((r) => r.pinned && r.slot === slot && r.track === idOf(file)));
