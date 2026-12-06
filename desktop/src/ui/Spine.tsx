import { useEffect, useState, type CSSProperties } from "react";
import type { Library, Track } from "../audio/library";
import { coverFileFor } from "../core/room";
import { coverColour, spineLook } from "../core/spine";
import { coverIndex } from "./Room";

// ── colour from the cover ─────────────────────────────────────────────────

const colours = new Map<string, string | null>(); // cover file → its main colour (null: none)
const waiting = new Map<string, Promise<string | null>>();
let running = 0;
const queue: (() => void)[] = [];

function slot<T>(job: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const go = () => {
      running++;
      job().then(resolve, reject).finally(() => {
        running--;
        queue.shift()?.();
      });
    };
    if (running < 4) go();
    else queue.push(go);
  });
}

async function readColour(lib: Library, file: string): Promise<string | null> {
  const url = await lib.source.url(`.saics/covers/${file}`).catch(() => null);
  if (!url) return null;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 24;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(img, 0, 0, 24, 24);
    return coverColour(g.getImageData(0, 0, 24, 24).data);
  } catch {
    return null;
  } finally {
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  }
}

/** The main colour of a song's cover, read once per cover and kept; `fallback` until then, or without one. */
export function useSpineColour(track: Track | null, lib: Library, fallback: string): string {
  const [colour, setColour] = useState<string | null>(null);
  const key = track ? `${track.id}|${track.group}` : "";
  useEffect(() => {
    setColour(null);
    if (!track) return;
    let live = true;
    void (async () => {
      const file = coverFileFor(track, lib.tracks, await coverIndex(lib));
      if (!file) return;
      if (colours.has(file)) return live && setColour(colours.get(file)!);
      let p = waiting.get(file);
      if (!p) {
        p = slot(() => readColour(lib, file)).then((c) => (colours.set(file, c), c));
        waiting.set(file, p);
      }
      const c = await p;
      if (live) setColour(c);
    })();
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, lib]);
  return colour ?? fallback;
}

// ── the spine ─────────────────────────────────────────────────────────────

/** Ink or paper print, whichever reads on the colour. */
export function printOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  return lum > 150 ? "var(--ink)" : "var(--card)";
}

/**
 * One record on its edge: a card spine in the cover's colour, lit from the left, with a little wear
 * and sometimes a printed band. No words on it; its name shows in a tag on hover or focus.
 */
export function Spine({ id, name, colour, width, height, className, dim, playing, onClick, label, expanded }: {
  id: string; name: string; colour: string; width: number; height: number | string; className?: string;
  dim?: boolean; playing?: boolean; onClick: () => void; label?: string; expanded?: boolean;
}) {
  const look = spineLook(id);
  const style = {
    "--c": colour,
    "--print": printOn(colour),
    "--wear": look.wear.toFixed(2),
    "--shade": look.shade.toFixed(2),
    width: Math.max(4, width * look.width),
    height: typeof height === "number" ? height * look.height : `calc(${height} * ${look.height.toFixed(3)})`,
  } as CSSProperties;
  return (
    <button className={`spine${dim ? " dim" : ""}${playing ? " playing" : ""}${className ? ` ${className}` : ""}`}
      style={style} onClick={onClick} aria-label={label ?? name} aria-expanded={expanded}>
      {look.band ? <i className="spine-band" style={{ top: `${look.band.at * 100}%`, height: `${look.band.size * 100}%` }} /> : null}
      <i className="spine-mark" />
      <span className="spine-tag" aria-hidden="true">{name}</span>
    </button>
  );
}
