import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { groupTracks, type Library, type SongGroup } from "../audio/library";
import type { Player } from "../audio/player";
import { fillCubbies, fitCover, sleeveColour, toScreen } from "../core/room";
import { Sleeve, useCoverUrl, type Box } from "./Room";
import { mainVersion } from "./Shelf";
import { Spine, useSpineColour } from "./Spine";
import { displayName, matchesSearch, versionLabel } from "./names";

export interface WallMap { w: number; h: number; cells: Box[]; search: { x: number; y: number; w: number } }

let wallMap: Promise<WallMap> | null = null;
export function loadWallMap(): Promise<WallMap> {
  wallMap ??= fetch("room/wall.json").then((r) => r.json() as Promise<WallMap>);
  return wallMap;
}

const SPINE_MAX = 14;
const SPINE_MIN = 5;
const FACE = 0.82; // a face-out cover, as a share of its cubby's height

/**
 * The cubby wall: every song group as a spine in the white cubbies, A–Z, filling left to right and
 * top to bottom; the playing song and Liked songs face-out where there's room. Search fades the
 * rest. A song with several versions opens them under its cubby.
 */
export function CubbyWall({ player, lib, onBack, active }: { player: Player; lib: Library; onBack: () => void; active: boolean }) {
  const view = useRef<HTMLDivElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  const [map, setMap] = useState<WallMap | null>(null);
  const [size, setSize] = useState({ w: 1280, h: 800 });
  const [picture, setPicture] = useState(true);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const groups = useMemo(() => groupTracks(lib.tracks), [lib]);

  useEffect(() => void loadWallMap().then(setMap), []);
  useLayoutEffect(() => {
    const el = view.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (active) searchBox.current?.focus({ preventScroll: true });
    else setOpen(null);
  }, [active]);

  const playing = player.state().track;
  const playingKey = playing ? playing.group || playing.file : "";
  const likedKeys = new Set(lib.tracks.filter((t) => player.liked.has(t.file)).map((t) => t.group || t.file));

  if (!map) return <section className="wall" ref={view} />;
  const fit = fitCover(size.w, size.h, map.w, map.h, 0.5);
  const at = (fx: number, fy: number) => toScreen(fit, map.w, map.h, fx, fy);
  // Cubbies the crop hides take no records: the songs move on to the ones in view.
  const cells = map.cells.map((c) => {
    const a = at(c.x, c.y);
    const w = c.w * map.w * fit.scale;
    const h = c.h * map.h * fit.scale;
    const inView = a.x >= 0 && a.y >= 0 && a.x + w <= size.w && a.y + h <= size.h;
    return { x: a.x, y: a.y, w, h, inView };
  });
  const room = cells.reduce((s, c) => s + (c.inView ? c.w : 0), 0);
  const faceKeys = [playingKey, ...groups.map((g) => g.id).filter((k) => likedKeys.has(k))].filter(Boolean);
  const cellH = cells.find((c) => c.inView)?.h ?? 100;
  const spine = Math.max(SPINE_MIN, Math.min(SPINE_MAX, (room / Math.max(1, groups.length)) * 0.97));
  const faceCost = Math.ceil((cellH * FACE + 4) / spine);
  const caps = cells.map((c) => (c.inView ? Math.floor(c.w / spine) : 0));
  const spare = caps.reduce((a, b) => a + b, 0) - groups.length - cells.filter((c) => c.inView).length; // a little slack per cubby
  const faces = new Set(faceKeys.slice(0, Math.max(0, Math.floor(spare / Math.max(1, faceCost - 1)))));
  const filled = fillCubbies(groups.map((g) => g.id), caps, (k) => (faces.has(k) ? faceCost : 1));
  const byKey = new Map(groups.map((g) => [g.id, g]));
  const s = at(map.search.x, map.search.y);

  return (
    <section className={`wall${picture ? "" : " no-picture"}`} ref={view} aria-label="Every song">
      {picture ? (
        <img className="room-picture" src="room/wall.jpg" alt="" draggable={false} onError={() => setPicture(false)}
          style={{ left: fit.offX, top: fit.offY, width: map.w * fit.scale, height: map.h * fit.scale }} />
      ) : null}
      <button className="wall-back" onClick={onBack}>Back to the room</button>
      <label className="wall-search" style={{ left: Math.max(24, s.x), top: Math.max(12, s.y - 20), width: Math.max(220, map.search.w * map.w * fit.scale) }}>
        <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M13 13l5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <input ref={searchBox} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${groups.length} songs`} aria-label="Search songs" />
      </label>
      {cells.map((c, i) =>
        c.inView ? (
          <div key={i} className="cubby" style={{ left: c.x, top: c.y, width: c.w, height: c.h }}>
            {filled[i].map((key) => {
              const g = byKey.get(key)!;
              return (
                <CubbyRecord key={key} g={g} lib={lib} face={faces.has(key)} spine={spine} height={c.h} dim={!matchesSearch(g, q)}
                  playing={key === playingKey} open={open === key} flip={c.x + c.w / 2 > size.w / 2}
                  onClick={() => (g.versions.length > 1 ? setOpen(open === key ? null : key) : player.playTrack(g.versions[0]))} />
              );
            })}
            {open && filled[i].includes(open) ? (
              <div className="versions-row" role="group" aria-label="Versions">
                {byKey.get(open)!.versions.map((v) => (
                  <button key={v.file} className="version-chip" onClick={() => player.playTrack(v)} title={v.file}>
                    {versionLabel(v.version)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null,
      )}
    </section>
  );
}

function CubbyRecord({ g, lib, face, spine, height, dim, playing, open, flip, onClick }: {
  g: SongGroup; lib: Library; face: boolean; spine: number; height: number; dim: boolean; playing: boolean; open: boolean; flip: boolean; onClick: () => void;
}) {
  const title = displayName(g.name).title;
  const colour = sleeveColour(g.id);
  const cover = useCoverUrl(face ? mainVersion(g.versions) : null, lib);
  const n = g.versions.length;
  const label = `${title}${n > 1 ? `, ${n} versions` : ""}${playing ? ", playing" : ""}`;
  if (face) {
    const side = height * FACE;
    return (
      <button className={`cubby-face${dim ? " dim" : ""}${playing ? " playing" : ""}`} onClick={onClick} title={title} aria-label={label}
        aria-expanded={n > 1 ? open : undefined} style={{ width: side, height: side }}>
        <Sleeve url={cover} name={title} colour={colour} className="cubby-sleeve" />
      </button>
    );
  }
  return <CubbySpine g={g} lib={lib} spine={spine} height={height * 0.86} dim={dim} playing={playing} open={open} label={label} title={title} flip={flip} onClick={onClick} />;
}

function CubbySpine({ g, lib, spine, height, dim, playing, open, label, title, flip, onClick }: {
  g: SongGroup; lib: Library; spine: number; height: number; dim: boolean; playing: boolean; open: boolean; label: string; title: string; flip: boolean; onClick: () => void;
}) {
  const colour = useSpineColour(mainVersion(g.versions), lib, sleeveColour(g.id));
  return (
    <Spine id={g.id} name={title} label={label} colour={colour} width={spine} height={height} className={flip ? "cubby-spine flip" : "cubby-spine"}
      dim={dim} playing={playing} expanded={g.versions.length > 1 ? open : undefined} onClick={onClick} />
  );
}
