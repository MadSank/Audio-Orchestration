import { useEffect, useState } from "react";
import type { Source } from "../audio/source";
import { heardBySaics, LYRIC_KINDS, lineAt, lyricFile, parseLrc, type LrcLine, type LyricKind } from "../core/lrc";

type Forms = Partial<Record<LyricKind, LrcLine[]>> & { heard?: boolean }; // heard: written down by ear on the PC
const cache = new Map<string, Forms>(); // track id -> the forms it has (none: an empty object)

/** A song's lyric forms changed (Gemini made new ones): read them again. */
export function forgetLyrics(trackId: string): void {
  cache.delete(trackId);
}

async function load(source: Source, trackId: string): Promise<Forms> {
  const forms: Forms = {};
  await Promise.all(
    LYRIC_KINDS.map(async (kind) => {
      const text = await source.text(`.saics/lyrics/${lyricFile(trackId, kind)}`).catch(() => null);
      const parsed = text ? parseLrc(text) : [];
      if (parsed.length) forms[kind] = parsed;
      if (text && kind === "orig") forms.heard = heardBySaics(text);
    }),
  );
  return forms;
}

/**
 * The line before, the current line large, and the next two, dim, in the chosen form (as sung, romanised or
 * English). Reads `.saics/lyrics/<id>[.roman|.en].lrc` from the music folder; a song without the
 * chosen form shows its original lyrics, and a song with none shows nothing. `onKinds` hears which
 * forms the song has, so the toggle can skip the rest. The line comes from the song position on
 * every update (4 times a second), so Forever jumps and turning the record move it either way.
 */
export function Lyrics({ trackId, position, source, mode, onKinds, version = 0 }: {
  trackId: string | null;
  version?: number; // bumped when a song gains lyric forms
  position: () => number;
  source: Source;
  mode: LyricKind;
  onKinds?: (have: ReadonlySet<LyricKind>) => void;
}) {
  const [forms, setForms] = useState<Forms>(() => (trackId ? (cache.get(trackId) ?? {}) : {}));
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!trackId) return setForms({});
    const known = cache.get(trackId);
    if (known) return setForms(known);
    setForms({});
    let live = true;
    void load(source, trackId).then((f) => {
      cache.set(trackId, f);
      if (live) setForms(f);
    });
    return () => {
      live = false;
    };
  }, [trackId, source, version]);

  useEffect(() => {
    onKinds?.(new Set(LYRIC_KINDS.filter((k) => forms[k])));
  }, [forms, onKinds]);

  const lines = forms[mode] ?? forms.orig ?? null;

  useEffect(() => {
    if (!lines) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [lines]);

  if (!lines) return null;
  const i = lineAt(lines, position());
  const at = (k: number) => (k >= 0 ? (lines[k]?.line ?? "") : "");
  return (
    <div className="lyrics" aria-label="Lyrics">
      <p className="lyric-prev">{at(i - 1)}</p>
      <p className="lyric-now">{at(i)}</p>
      <p className="lyric-next">{at(i + 1)}</p>
      <p className="lyric-next">{at(i + 2)}</p>
      {forms.heard ? <p className="lyric-heard">heard by SAICS</p> : null}
    </div>
  );
}
