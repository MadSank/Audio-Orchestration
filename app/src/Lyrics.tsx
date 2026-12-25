import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import SaicsPlayer from "../modules/saics-player";
import { heardBySaics, LYRIC_KINDS, lineAt, parseLrc, type LrcLine, type LyricKind, type LyricMode } from "./lrc";
import { Narrow, Head } from "./obi";
import { romanLines } from "./romanise";
import { positionAt, reported, type SongClock } from "./songclock";
import { color, font } from "./theme/tokens";

type Forms = Partial<Record<LyricKind, LrcLine[]>> & { heard?: boolean }; // heard: written down by ear on the PC
const cache = new Map<string, Forms>(); // track id -> the forms it has (none: an empty object)

async function load(trackId: string): Promise<Forms> {
  const forms: Forms = {};
  await Promise.all(
    LYRIC_KINDS.map(async (kind) => {
      const text = await SaicsPlayer.getLyrics(trackId, kind).catch(() => null);
      const parsed = text ? parseLrc(text) : [];
      if (parsed.length) forms[kind] = parsed;
      if (text && kind === "orig") forms.heard = heardBySaics(text);
    }),
  );
  forms.roman ??= (forms.orig && romanLines(forms.orig)) ?? undefined; // the PC's spelling wins; else by rule
  return forms;
}

const reread = new Set<(trackId: string) => void>();

/** Lyrics for this song were just looked up: read them again, also where they're showing. */
export function lyricsFound(trackId: string) {
  cache.delete(trackId);
  reread.forEach((f) => f(trackId));
}

/**
 * Now Playing only (never Ride mode): the lyric line now, and the next one dim, in the chosen
 * form (as sung, romanised or English; a song without that form shows its original lyrics). The player
 * reports its position about once a second; between reports the position runs on with the clock,
 * and every report (a Forever jump, a seek, a new song in a mix) resets it, so the line can go
 * backwards as easily as forwards.
 */
export function Lyrics({ trackId, positionMs, playing, k, mode, onKinds }: {
  trackId?: string;
  positionMs: number;
  playing: boolean;
  k: number;
  mode: LyricKind;
  onKinds?: (have: ReadonlySet<LyricKind>) => void;
}) {
  const [forms, setForms] = useState<Forms>(() => (trackId ? (cache.get(trackId) ?? {}) : {}));
  const [, setTick] = useState(0);
  const [found, setFound] = useState(0);
  useEffect(() => {
    const f = (id: string) => id === trackId && setFound((n) => n + 1);
    reread.add(f);
    return () => {
      reread.delete(f);
    };
  }, [trackId]);
  const clock = useRef<SongClock | null>(null);
  clock.current = reported(clock.current, positionMs, playing, Date.now());

  useEffect(() => {
    if (!trackId) return setForms({});
    const known = cache.get(trackId);
    if (known) return setForms(known);
    setForms({});
    let live = true;
    void load(trackId).then((f) => {
      cache.set(trackId, f);
      if (live) setForms(f);
    });
    return () => {
      live = false;
    };
  }, [trackId, found]);

  useEffect(() => {
    onKinds?.(new Set(LYRIC_KINDS.filter((f) => forms[f])));
  }, [forms, onKinds]);

  const lines = forms[mode] ?? forms.orig ?? null;

  useEffect(() => {
    if (!lines || !playing) return;
    const id = setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [lines, playing]);

  if (!lines) return null;
  const now = positionAt(clock.current, Date.now()) / 1000;
  const i = lineAt(lines, now);
  return (
    <View accessibilityLabel="Lyrics" style={{ minHeight: 58 * k, justifyContent: "flex-end", marginTop: 4 }}>
      <Head size={20 * k} style={{ fontFamily: font.narrowBold }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.8}>{i >= 0 ? lines[i].line : ""}</Head>
      <Narrow numberOfLines={1} c={color.unread}>{lines[i + 1]?.line ?? ""}</Narrow>
      {forms.heard ? <Narrow size={14} c={color.unread}>heard by SAICS</Narrow> : null}
    </View>
  );
}

let mode: LyricMode = "orig"; // the Lyrics word on Now Playing; kept while the app runs
export const lyricMode = () => mode;
export function setLyricMode(m: LyricMode): LyricMode {
  mode = m;
  return m;
}
