import { useEffect } from "react";

import SaicsPlayer from "../modules/saics-player";
import { lyricsFound } from "./Lyrics";
import { lookOnline, type Fetch } from "./online";
import { usePlayerState } from "./usePlayer";

const get: Fetch = (url, headers) => fetch(url, { headers });

const base64 = (b: Blob) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(b);
  });

/**
 * Lyrics and a cover for the song playing, looked up online once, while the app is on screen and
 * only when "Find them online" is on. What a look-up surely found (or surely didn't) is kept; one
 * that failed is tried again the next time the song plays.
 */
export function Lookups() {
  const state = usePlayerState();
  const id = state?.online ? state.trackId : undefined;
  const path = state?.path;
  const uri = state?.versions?.[(state.versionIndex ?? 1) - 1]?.uri;
  useEffect(() => {
    if (!id || !path || !uri) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const go = async () => {
      const want = await SaicsPlayer.onlineWants(id);
      if (want.lyrics && (await SaicsPlayer.getLyrics(id))) want.lyrics = false; // the PC's are better
      if (!alive || (!want.lyrics && !want.cover)) return;
      const t = await SaicsPlayer.getTimeline(); // matching needs the real length, known once decoded
      if (!alive) return;
      if (!t?.complete || t.id !== uri) {
        timer = setTimeout(() => void go().catch(() => {}), 3000);
        return;
      }
      const found = await lookOnline(path, t.duration, get, want);
      if (!alive) return; // another song, or switched off meanwhile
      if (found.lyrics !== undefined) await SaicsPlayer.saveOnlineLyrics(id, found.lyrics);
      if (found.lyrics) lyricsFound(id);
      if (found.cover !== undefined) await SaicsPlayer.saveOnlineCover(id, found.cover && (await base64(found.cover)));
    };
    void go().catch(() => {});
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [id, path, uri]);
  return null;
}
