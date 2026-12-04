import { useEffect, useState } from "react";
import type { Source } from "../audio/source";
import { lineAt, parseLrc, type LrcLine } from "../core/lrc";

const cache = new Map<string, LrcLine[] | null>(); // track id -> lines (null: this song has none)

/**
 * The current lyric line, large, and the next one, dim. Reads `.saics/lyrics/<id>.lrc` from the
 * music folder; a song without one shows nothing. The line comes from the song position on every
 * update (4 times a second), so Forever jumps and turning the record move it either way.
 */
export function Lyrics({ trackId, position, source }: { trackId: string | null; position: () => number; source: Source }) {
  const [lines, setLines] = useState<LrcLine[] | null>(trackId ? (cache.get(trackId) ?? null) : null);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!trackId) return setLines(null);
    if (cache.has(trackId)) return setLines(cache.get(trackId) ?? null);
    setLines(null);
    let live = true;
    void source
      .text(`.saics/lyrics/${trackId}.lrc`)
      .catch(() => null)
      .then((text) => {
        const parsed = text ? parseLrc(text) : [];
        cache.set(trackId, parsed.length ? parsed : null);
        if (live) setLines(parsed.length ? parsed : null);
      });
    return () => {
      live = false;
    };
  }, [trackId, source]);

  useEffect(() => {
    if (!lines) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [lines]);

  if (!lines) return null;
  const i = lineAt(lines, position());
  const now = i >= 0 ? lines[i].line : "";
  const next = lines[i + 1]?.line ?? "";
  return (
    <div className="lyrics" aria-label="Lyrics">
      <p className="lyric-now">{now}</p>
      <p className="lyric-next">{next}</p>
    </div>
  );
}
