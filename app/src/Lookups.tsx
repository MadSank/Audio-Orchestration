import { useEffect } from "react";

import SaicsPlayer from "../modules/saics-player";
import { lyricsFound } from "./Lyrics";
import { lookLyrics, type Fetch } from "./online";
import { usePlayerState } from "./usePlayer";

const get: Fetch = (url, headers) => fetch(url, { headers });

/**
 * Lyrics for the song playing, looked up online once, while the app is on screen and
 * only when "Find lyrics online" is on. What a look-up surely found (or surely didn't) is kept; one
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
      if (!(await SaicsPlayer.lyricsWanted(id)) || (await SaicsPlayer.getLyrics(id))) return; // the PC's are better
      if (!alive) return;
      const t = await SaicsPlayer.getTimeline(); // matching needs the real length, known once decoded
      if (!alive) return;
      if (!t?.complete || t.id !== uri) {
        timer = setTimeout(() => void go().catch(() => {}), 3000);
        return;
      }
      const found = await lookLyrics(path, t.duration, get);
      if (!alive || found === undefined) return; // another song, switched off meanwhile, or it failed
      await SaicsPlayer.saveOnlineLyrics(id, found);
      if (found) lyricsFound(id);
    };
    void go().catch(() => {});
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [id, path, uri]);
  return null;
}
