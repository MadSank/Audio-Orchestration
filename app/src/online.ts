/**
 * Covers and lyrics for a song, looked up from the browser or the phone (app/src/online.ts is a copy;
 * app/tools/online.test.mjs keeps the two the same): the same strict matching as the PC's
 * engine/saics/lyrics.py and covers.py (better nothing than the wrong song). Only the title and
 * artist guessed from the file name are sent, to LRCLIB (lyrics) and iTunes Search (covers).
 */

/** LRCLIB requires every app to say who is asking (lrclib.net/docs); browsers can't set User-Agent. */
const LRCLIB_CLIENT = { "Lrclib-Client": "SAICS v1.0 (https://github.com/MadSank/Audio-Orchestration)" };

export type Fetch = (url: string, headers?: Record<string, string>) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; blob(): Promise<Blob> }>;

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

interface ItunesResult { trackName?: string; artistName?: string; trackTimeMillis?: number; artworkUrl100?: string }

/** The iTunes result that is surely this song, closest in length (covers.pick_itunes), or null. */
export function pickItunes(results: ItunesResult[], title: string, artist: string | null, durationS: number): ItunesResult | null {
  const want = tokens(title);
  let best: [number, ItunesResult] | null = null;
  for (const r of results) {
    if (!r || typeof r !== "object") continue;
    const have = tokens(strip(typeof r.trackName === "string" ? r.trackName : ""));
    const secs = (r.trackTimeMillis ?? 0) / 1000;
    if (artist) {
      if (overlap(tokens(artist), tokens(r.artistName)) < 0.5 || cover(want, have) < 0.6) continue;
    } else {
      const same = want.size === have.size && [...want].every((x) => have.has(x));
      if (!want.size || !same || !durationS || Math.abs(secs - durationS) > 0.1 * durationS) continue;
    }
    const d = durationS ? Math.abs(secs - durationS) : 0;
    if (!best || d < best[0]) best = [d, r];
  }
  return best ? best[1] : null;
}

/** Covers come only from Apple's image servers, over https (the privacy page names iTunes, nothing else). */
export function isAppleArt(url: unknown): url is string {
  return typeof url === "string" && /^https:\/\/(?:[a-z0-9-]+\.)*mzstatic\.com\//i.test(url);
}

export const art600 = (url: string) => url.replace(/\/\d+x\d+(bb)?\.(jpg|png)$/, "/600x600$1.$2");

/**
 * Lyrics (synced LRC) and a cover for one song: null where nothing surely matches, undefined where
 * the lookup failed (offline, blocked, a server error) or `want` leaves it out, so it is tried again
 * on a later visit.
 */
export async function lookOnline(file: string, durationS: number, get: Fetch, want = { lyrics: true, cover: true }): Promise<{ lyrics: string | null | undefined; cover: Blob | null | undefined }> {
  const [title, artist] = queryFor(file);
  if (!title) return { lyrics: null, cover: null };
  const json = async (url: string, headers?: Record<string, string>) => {
    try {
      const r = await get(url, headers);
      return r.ok ? ((await r.json()) as unknown) : undefined;
    } catch {
      return undefined;
    }
  };
  const query = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const q = query(artist ? { track_name: title, artist_name: artist } : { q: title });
  const recs = want.lyrics ? ((await json(`https://lrclib.net/api/search?${q}`, LRCLIB_CLIENT)) as LrcRecord[] | undefined) : undefined;
  const lyrics = recs === undefined ? undefined : Array.isArray(recs) ? (pickLyrics(recs, title, artist, durationS)?.syncedLyrics ?? null) : null;

  if (!want.cover) return { lyrics, cover: undefined };
  const term = query({ term: artist ? `${artist} ${title}` : title, entity: "song", limit: "5" });
  const it = (await json(`https://itunes.apple.com/search?${term}`)) as { results?: ItunesResult[] } | undefined;
  if (it === undefined) return { lyrics, cover: undefined };
  const hit = it?.results ? pickItunes(it.results, title, artist, durationS) : null;
  let img: Blob | null | undefined = null;
  if (isAppleArt(hit?.artworkUrl100)) {
    try {
      const r = await get(art600(hit.artworkUrl100));
      img = r.ok ? await r.blob() : undefined;
    } catch {
      img = undefined;
    }
  }
  return { lyrics, cover: img };
}
