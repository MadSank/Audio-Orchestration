// Copied from app/src/names.ts (the phone app): keep the two in step.
/**
 * Display names from file names (bundles carry no tags). Removes downloader noise and splits
 * "Artist - Title" when that's what the name looks like.
 */
/** Speed's word: "Speed" at Normal, else the speed and its factor ("Nightcore ×1.3"). */
export function speedLabel(s: { name: string; rate: number }): string {
  return s.rate === 1 ? "Speed" : `${s.name} ×${s.rate}`;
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

/** The song search (cubby wall, crate): the group's name, or any version's title or file name. */
export function matchesSearch(group: { name: string; versions: { title: string; file: string }[] }, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return group.name.toLowerCase().includes(needle) || group.versions.some((v) => v.title.toLowerCase().includes(needle) || v.file.toLowerCase().includes(needle));
}
