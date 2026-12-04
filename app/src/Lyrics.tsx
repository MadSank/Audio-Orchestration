import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import SaicsPlayer from "../modules/saics-player";
import { lineAt, parseLrc, type LrcLine } from "./lrc";
import { Narrow, Serif } from "./obi";
import { color } from "./theme/tokens";

const cache = new Map<string, LrcLine[] | null>(); // track id -> lines (null: none)

/**
 * Now Playing only (never Ride mode): the lyric line now, and the next one dim. The player
 * reports its position about once a second; between reports the position runs on with the clock,
 * and every report (a Forever jump, a seek, a new song in a mix) resets it, so the line can go
 * backwards as easily as forwards.
 */
export function Lyrics({ trackId, positionMs, playing, k }: { trackId?: string; positionMs: number; playing: boolean; k: number }) {
  const [lines, setLines] = useState<LrcLine[] | null>(trackId ? (cache.get(trackId) ?? null) : null);
  const [, setTick] = useState(0);
  const base = useRef({ pos: positionMs, at: Date.now() });
  base.current = base.current.pos === positionMs ? base.current : { pos: positionMs, at: Date.now() };

  useEffect(() => {
    if (!trackId) return setLines(null);
    if (cache.has(trackId)) return setLines(cache.get(trackId) ?? null);
    setLines(null);
    let live = true;
    SaicsPlayer.getLyrics(trackId)
      .catch(() => null)
      .then((text) => {
        const parsed = text ? parseLrc(text) : [];
        cache.set(trackId, parsed.length ? parsed : null);
        if (live) setLines(parsed.length ? parsed : null);
      });
    return () => {
      live = false;
    };
  }, [trackId]);

  useEffect(() => {
    if (!lines || !playing) return;
    const id = setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [lines, playing]);

  if (!lines) return null;
  const now = (base.current.pos + (playing ? Date.now() - base.current.at : 0)) / 1000;
  const i = lineAt(lines, now);
  return (
    <View accessibilityLabel="Lyrics" style={{ minHeight: 58 * k, justifyContent: "flex-end", marginTop: 4 }}>
      <Serif size={20 * k} numberOfLines={2}>{i >= 0 ? lines[i].line : ""}</Serif>
      <Narrow numberOfLines={1} c={color.unread}>{lines[i + 1]?.line ?? ""}</Narrow>
    </View>
  );
}

let shown = true; // the Lyrics word on Now Playing; kept while the app runs
export const lyricsShown = () => shown;
export function showLyrics(on: boolean): boolean {
  shown = on;
  return on;
}
