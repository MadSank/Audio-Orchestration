/** Finding and ordering songs, for the Crate and the Groups screen. */
export type Filter = "all" | "key" | "tempo" | "pending";
type Version = { title: string; version: string; file: string; camelot: string; bpm: number; trackId: string };
type Song = { name: string; versions: Version[] };

export const main = <V extends Version>(g: { versions: V[] }): V => g.versions.find((v) => v.version === "original") ?? g.versions[0];

/** For searching: lower case, with accents and punctuation out, so "ecole" finds "École". */
const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Every word has to appear somewhere in the song: its name, a version, a key or a tempo. */
export function songMatches(g: Song, q: string): boolean {
  const words = fold(q).split(" ").filter(Boolean);
  if (!words.length) return true;
  const text = fold([g.name, ...g.versions.flatMap((v) => [v.title, v.version, v.file, v.camelot, v.bpm ? String(Math.round(v.bpm)) : ""])].join(" "));
  return words.every((w) => text.includes(w));
}

/** The songs for a filter; by key and by tempo, those without one yet go last. */
export function sorted<G extends Song>(groups: G[], filter: Filter): G[] {
  if (filter === "pending") return groups.filter((g) => g.versions.every((v) => !v.trackId));
  const last = (a: boolean, b: boolean) => Number(a) - Number(b);
  if (filter === "key") return [...groups].sort((a, b) => last(!main(a).camelot, !main(b).camelot) || main(a).camelot.localeCompare(main(b).camelot, undefined, { numeric: true }));
  if (filter === "tempo") return [...groups].sort((a, b) => last(!main(a).bpm, !main(b).bpm) || main(a).bpm - main(b).bpm);
  return groups;
}
