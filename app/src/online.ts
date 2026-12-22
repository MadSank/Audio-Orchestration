/**
 * Lyrics for a song, looked up from the browser or the phone (app/src/online.ts is a copy;
 * app/tools/online.test.mjs keeps the two the same): the same strict matching as the PC's
 * engine/saics/lyrics.py (better nothing than the wrong song). Only the title and artist guessed
 * from the file name are sent, to LRCLIB.
 */

/** LRCLIB requires every app to say who is asking (lrclib.net/docs); browsers can't set User-Agent. */
const LRCLIB_CLIENT = { "Lrclib-Client": "SAICS v1.0 (https://github.com/MadSank/Audio-Orchestration)" };

export type Fetch = (url: string, headers?: Record<string, string>) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const CJK = "\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}";
const TOKEN = new RegExp(`[${CJK}]|[^\\s\\p{P}\\p{S}${CJK}]+`, "gu");

export function tokens(s: unknown): Set<string> {
  return new Set((typeof s === "string" ? s : "").normalize("NFKC").toLowerCase().match(TOKEN) ?? []);
}
const overlap = (a: Set<string>, b: Set<string>) => (a.size && b.size ? [...a].filter((x) => b.has(x)).length / Math.min(a.size, b.size) : 0);
const cover = (want: Set<string>, have: Set<string>) => (want.size ? [...want].filter((x) => have.has(x)).length / want.size : 0);

const FILLER = new RegExp(
  [
    "official\\s*(?:music\\s*)?(?:video|audio|mv|lyrics?\\s*video|visuali[sz]er)?", "music\\s*video", "full\\s*(?:song|ver(?:sion)?\\.?)",
    "\\bmv\\b", "\\bhq\\b", "\\bhd\\b", "\\b4k\\b", "\\baudio\\b", "\\bvideo\\b", "\\blyrics?\\b", "\\bremaster(?:ed)?\\b(?:\\s*\\d{4})?",
    "\\b(?:feat|ft)\\b\\.?.*?(?=[(\\[-]|$)", "tiktok(?:\\s*(?:version|original))?", "\\btopic\\b",
    "\\b(?:slowed|reverb|sped\\s*up|nightcore|lofi|lo-fi|8d|bass\\s*boosted|instrumental|karaoke|remix|cover|live)\\b",
  ].join("|"),
  "gi",
);
const TITLE_CUT = /\s(?:full\s+video\s+song|video\s+song|full\s+song|lyric(?:al)?\s+video|lyrical|full\s+video)\b/i;

const strip = (s: string) =>
  s.replace(FILLER, " ").replace(/[()[\]【】「」『』+|_]/g, " ").replace(/\s+/g, " ").replace(/^[\s-]+|[\s-]+$/g, "");

/** `[title, artist or null]` from a file name: an artist only when the name reads `Artist - Title`. */
export function queryFor(file: string): [string, string | null] {
  let s = file.split("/").pop()!.replace(/\.[^.]+$/, "").replace(/_/g, " ");
  s = s.replace(/^\d{1,3}[\s.-]+(?=\D)/, ""); // a track number
  const cut = TITLE_CUT.exec(s);
  if (cut && s.slice(0, cut.index).split(/\s+/).length >= 2) s = s.slice(0, cut.index);
  const br = /[「『]([^」』]+)[」』]/.exec(s);
  if (br && !s.includes(" - ")) return [strip(br[1]), strip(s.slice(0, br.index)) || null];
  const dash = s.indexOf(" - ");
  if (dash > 0) {
    const artist = strip(s.slice(0, dash));
    const title = strip(s.slice(dash + 3));
    if (artist && title) return [title, artist];
  }
  return [strip(s.replace(/ - /g, " ")), null];
}

interface LrcRecord { trackName?: string; artistName?: string; duration?: number; syncedLyrics?: string | null; instrumental?: boolean; id?: number }

/** The one LRCLIB record that is surely this song (lyrics.classify), or null. */
export function pickLyrics(records: LrcRecord[], title: string, artist: string | null, durationS: number, tolS = 2): LrcRecord | null {
  const wantT = tokens(title);
  const wantA = tokens(artist);
  const fits = records.filter((r) => {
    if (!r || typeof r !== "object") return false; // a reply is outside data: anything may be in it
    const d = Math.abs(Number(r.duration ?? 0) - durationS);
    if (!(d <= tolS) || overlap(wantT, tokens(r.trackName)) < 0.8) return false;
    if (artist) return overlap(wantA, tokens(r.artistName)) >= 0.5;
    return cover(wantT, new Set([...tokens(r.trackName), ...tokens(r.artistName)])) >= 0.6;
  });
  const ok = fits.filter((r) => typeof r.syncedLyrics === "string" && r.syncedLyrics && !r.instrumental);
  if (!ok.length) return null;
  const dist = (r: LrcRecord) => Math.abs(Number(r.duration ?? 0) - durationS);
  const best = Math.min(...ok.map(dist));
  const top = ok.filter((r) => dist(r) - best < 1e-6);
  const words = (r: LrcRecord) => [...tokens(r.syncedLyrics!.replace(/\[[^\]]*\]/g, " "))].join(" ");
  if (top.some((r) => words(r) !== words(top[0]))) return null; // two different lyrics fit equally well
  return top.reduce((a, b) => ((a.id ?? 0) <= (b.id ?? 0) ? a : b));
}

/**
 * Synced lyrics (LRC) for one song: null where nothing surely matches, undefined where the lookup
 * failed (offline, blocked, a server error), so it is tried again on a later visit.
 */
export async function lookLyrics(file: string, durationS: number, get: Fetch): Promise<string | null | undefined> {
  const [title, artist] = queryFor(file);
  if (!title) return null;
  const params = Object.entries(artist ? { track_name: title, artist_name: artist } : { q: title });
  const q = params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  try {
    const r = await get(`https://lrclib.net/api/search?${q}`, LRCLIB_CLIENT);
    if (!r.ok) return undefined;
    const recs = (await r.json()) as LrcRecord[];
    return Array.isArray(recs) ? (pickLyrics(recs, title, artist, durationS)?.syncedLyrics ?? null) : null;
  } catch {
    return undefined;
  }
}
