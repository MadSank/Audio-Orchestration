import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Library, Track } from "../audio/library";
import type { Player, PlayerEvent } from "../audio/player";
import { modeLabel, nextMode, type LyricKind, type LyricMode } from "../core/lrc";
import { armAngle, coverFileFor, fitCover, parseCoverIndex, sleeveColour, toScreen, type Fit } from "../core/room";
import { Lyrics } from "./Lyrics";
import { LyricsLock } from "./Gemini";
import { displayName, versionLabel } from "./names";
import { useTurntable } from "./Turntable";
import { Shelf } from "./Shelf";
import { StationRack } from "./StationRack";
import { PIVOT, Tonearm, WallRecord } from "./WallRecord";
import { FOOTPRINT, hasWebGL, WallTurntable } from "./WallTurntable";

export interface Box { x: number; y: number; w: number; h: number }
export interface RoomMap {
  w: number;
  h: number;
  cover: Box;
  lyrics: Box;
  shelf: { x0: number; x1: number; y: number; h: number };
  rack: Box;
  anchorX: number;
}

let roomMap: Promise<RoomMap> | null = null;
/** `room/room.json`: where things go on the room picture, in picture fractions. */
export function loadRoomMap(): Promise<RoomMap> {
  roomMap ??= fetch("room/room.json").then((r) => r.json() as Promise<RoomMap>);
  return roomMap;
}

/** The room picture fitted to a view, and picture fractions in view pixels. */
export interface Placed {
  fit: Fit;
  map: RoomMap;
  at(fx: number, fy: number): { x: number; y: number };
  /** A width given as a fraction of the picture's width, in pixels. */
  px(fw: number): number;
  /** The view's size in pixels. */
  vw: number;
  vh: number;
}

export function place(map: RoomMap, vw: number, vh: number): Placed {
  const fit = fitCover(vw, vh, map.w, map.h, map.anchorX);
  return { fit, map, vw, vh, at: (fx, fy) => toScreen(fit, map.w, map.h, fx, fy), px: (fw) => fw * map.w * fit.scale };
}

// ── covers ────────────────────────────────────────────────────────────────

const coverIndexes = new WeakMap<Library, Promise<Map<string, string>>>();
export function coverIndex(lib: Library): Promise<Map<string, string>> {
  let p = coverIndexes.get(lib);
  if (!p) {
    p = lib.source.text(".saics/covers/index.json").catch(() => null).then(parseCoverIndex);
    coverIndexes.set(lib, p);
  }
  return p;
}

/** The track's downloaded cover as an image URL (null: none, draw a sleeve). Revoked on change. */
export function useCoverUrl(track: Track | null, lib: Library): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const key = track ? `${track.id}|${track.group}` : "";
  useEffect(() => {
    setUrl(null);
    if (!track) return;
    let live = true;
    let made: string | null = null;
    void (async () => {
      const file = coverFileFor(track, lib.tracks, await coverIndex(lib));
      if (!file || !live) return;
      made = await lib.source.url(`.saics/covers/${file}`).catch(() => null);
      if (live) setUrl(made);
      else if (made) URL.revokeObjectURL(made);
    })();
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, lib]);
  return url;
}

/** A sleeve: the downloaded cover, or the song's name on its own colour. */
export function Sleeve({ url, name, colour, className, style }: { url: string | null; name: string; colour: string; className?: string; style?: CSSProperties }) {
  return url ? (
    <img className={`sleeve ${className ?? ""}`} src={url} alt="" style={style} draggable={false} />
  ) : (
    <div className={`sleeve drawn ${className ?? ""}`} style={{ ...style, background: colour }} aria-hidden="true">
      <span>{name}</span>
    </div>
  );
}

// ── the room ──────────────────────────────────────────────────────────────

function storedLyricMode(): LyricMode {
  const v = localStorage.getItem("saics.lyrics");
  return v === "off" || v === "roman" || v === "en" ? v : "orig";
}

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const CHANGE_MS = 600;
export const EDGE = 24; // the closest any words or the card come to the window's edge
const CARD_W = 260;
const DECK_3D = hasWebGL(); // the 3D wall turntable; the flat record and the card where WebGL is missing

/** What's on the wall: one song's sleeve and record (and, during a change, the one leaving). */
interface Hung { key: string; track: Track | null; title: string; colour: string }

function hungFor(t: Track | null): Hung {
  const name = t ? displayName(t.groupName && t.version !== "original" ? t.groupName : t.title).title : "SAICS";
  return { key: t?.file ?? "", track: t, title: name, colour: sleeveColour(t?.group || t?.file || "saics") };
}

export function Room({ player, lib, onMore, onPlan, children, english, onEnglish, lyricsVersion = 0 }: {
  player: Player; lib: Library; onMore: () => void; onPlan: () => void; children?: (p: Placed) => ReactNode;
  /** Gemini English for this song: "locked", "ready", "working", an error, or null (not offered). */
  english?: (trackId: string) => string | null;
  onEnglish?: (trackId: string, title: string) => void;
  lyricsVersion?: number;
}) {
  const view = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<RoomMap | null>(null);
  const [size, setSize] = useState({ w: 1280, h: 800 });
  const [picture, setPicture] = useState(true);
  const recordBox = useRef<HTMLDivElement>(null);
  const [, setTick] = useState(0);
  const [leaving, setLeaving] = useState<Hung | null>(null);
  const [armTick, setArmTick] = useState(0);
  const [flashRing, setFlashRing] = useState(0);
  const [flash, setFlash] = useState<string | null>(null);
  const flashTimer = useRef(0);
  const [lyricMode, setLyricMode] = useState<LyricMode>(() => storedLyricMode());
  const [lyricKinds, setLyricKinds] = useState<ReadonlySet<LyricKind>>(new Set());
  const tt = useTurntable(player, recordBox, false);

  useEffect(() => void loadRoomMap().then(setMap), []);
  useLayoutEffect(() => {
    const el = view.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);

  const s = player.state();
  const t = s.track;
  const hung = hungFor(t);
  const shown = useRef<Hung>(hung);
  // A song change: the old sleeve and record slide out to the right, the new ones in from the left.
  if (shown.current.key !== hung.key) {
    const old = shown.current;
    shown.current = hung;
    if (old.key && !still()) queueMicrotask(() => setLeaving(old));
  }
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => setLeaving(null), CHANGE_MS);
    return () => clearTimeout(id);
  }, [leaving]);

  useEffect(
    () =>
      player.on((e: PlayerEvent | null) => {
        setTick((n) => n + 1);
        if (!e) return;
        if (e.type === "jump" && !still()) {
          setArmTick((n) => n + 1);
          setFlashRing((n) => n + 1);
        }
        if (e.type === "error") {
          setFlash(e.message);
          clearTimeout(flashTimer.current);
          flashTimer.current = window.setTimeout(() => setFlash(null), 4000);
        }
      }),
    [player],
  );
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 500); // the tonearm and the clock
    return () => clearInterval(id);
  }, []);

  const coverUrl = useCoverUrl(t, lib);
  const leavingUrl = useCoverUrl(leaving?.track ?? null, lib);

  const cycleLyrics = useCallback(
    () =>
      setLyricMode((m) => {
        const next = m === "off" ? "orig" : nextMode(m, lyricKinds);
        localStorage.setItem("saics.lyrics", next);
        return next;
      }),
    [lyricKinds],
  );

  const name = t ? displayName(t.groupName && t.version !== "original" ? t.groupName : t.title) : { title: "SAICS", artist: "" };
  const meta = [name.artist, t ? versionLabel(t.version) : "", s.bpm ? `${Math.round(s.bpm)} BPM` : "", s.camelot].filter(Boolean).join(" · ");
  const status =
    flash ??
    (s.loading ? "Loading…"
      : s.next ? `${s.next.kind === "portal" ? "Portal" : s.next.kind === "back" ? "Back" : "Cut"} in ${s.next.inBars} ${s.next.inBars === 1 ? "bar" : "bars"}: ${displayName(s.next.title).title}`
      : t && s.jumpPoints == null ? "Not analysed · plays straight through"
      : s.forever && s.jumpPoints === 0 ? "Forever · no loop points in this song"
      : s.jukebox ? `Jukebox · slot ${s.jukebox.slot} · ${s.forever ? "Forever" : `play ${Math.min(s.jukebox.done + 1, s.jukebox.completions)} of ${s.jukebox.completions}`}`
      : s.forever ? `Forever · ${s.jumps} ${s.jumps === 1 ? "jump" : "jumps"}`
      : s.station ?? "Pick a song or a station");
  const progress = player.duration() > 0 ? player.position() / player.duration() : 0;
  const liked = !!t && player.liked.has(t.file);

  const P = map ? place(map, size.w, size.h) : null;
  const deck3d = DECK_3D;
  let layout: ReactNode = null;
  if (P && map) {
    const c = P.at(map.cover.x, map.cover.y);
    const cw = P.px(map.cover.w);
    const rec = cw * 0.96; // the record, a little smaller than its sleeve, half out to the right
    const recStyle = { left: c.x + cw * 0.5 + (cw - rec) / 2 + cw * 0.04, top: c.y + (cw - rec) / 2, width: rec, height: rec };
    const raw = P.at(map.lyrics.x, map.lyrics.y);
    const lyr = { x: Math.max(EDGE, raw.x), y: raw.y }; // a narrow window crops the picture: the words stay in view
    const lyrW = P.px(map.lyrics.w) - (lyr.x - raw.x);
    const lyrH = map.lyrics.h * map.h * P.fit.scale;
    const titleW = Math.max(160, c.x - lyr.x - cw * 0.12);
    const titleH = lyr.y - c.y;
    // Two lines of title fit between the small lines above and the words below.
    const titleSize = Math.max(26, Math.min(112, (titleH - 92) / 2 / 0.92, titleW / 5.2));
    // The card stands right of the record, or under the sleeve when the window is too narrow for that.
    const besideX = recStyle.left + rec + (PIVOT.x - 600) * (rec / 600) + cw * 0.18;
    const beside = besideX + CARD_W + EDGE <= size.w;
    const card = beside ? { left: besideX, top: c.y + cw * 0.08 } : { left: Math.max(EDGE, Math.min(c.x, size.w - CARD_W - EDGE)), top: c.y + cw + cw * 0.12 };
    const pic = { left: P.fit.offX, top: P.fit.offY, width: map.w * P.fit.scale, height: map.h * P.fit.scale };
    layout = (
      <>
        {picture ? <img className="room-picture" src="room/room.jpg" alt="" style={pic} onError={() => setPicture(false)} draggable={false} /> : null}

        <div className="title-block" style={{ left: lyr.x, top: c.y, width: titleW, height: titleH }}>
          <div className="room-meta">{meta || " "}</div>
          <div className="room-status" aria-live="polite">{status}</div>
          <h1 className="room-title" style={{ fontSize: titleSize }}>{name.title}</h1>
          <div className="room-words">
            <button className={`room-word${s.forever ? " on" : ""}`} onClick={() => player.toggleForever()} aria-pressed={s.forever}>Forever</button>
            <button className="room-word" disabled title="Vinyl comes to the PC next">Vinyl</button>
            <button className={`room-word${lyricMode !== "off" ? " on" : ""}`} aria-pressed={lyricMode !== "off"} onClick={cycleLyrics}>{modeLabel(lyricMode)}</button>
            <button className={`room-word${liked ? " on" : ""}`} aria-pressed={liked} onClick={() => player.toggleLike(t)} disabled={!t}>{liked ? "Liked" : "Like"}</button>
            <span className="room-time" ref={(e) => void (tt.refs.time = e as unknown as HTMLDivElement | null)} />
          </div>
        </div>

        <div className="lyric-box" style={{ left: lyr.x, top: lyr.y, width: Math.min(lyrW, c.x - lyr.x - 12), height: lyrH, "--ls": `${lyrH / 7.9}px` } as CSSProperties}>
          {lyricMode !== "off" ? (
            <Lyrics trackId={t?.id || null} position={() => player.position()} source={lib.source} mode={lyricMode} onKinds={setLyricKinds} version={lyricsVersion} />
          ) : null}
          {lyricMode !== "off" && t?.id && lyricKinds.has("orig") && !lyricKinds.has("en") && english?.(t.id) ? (
            <LyricsLock state={english(t.id)!} onOpen={() => onEnglish?.(t.id, name.title)} />
          ) : null}
        </div>

        {deck3d ? (
          <WallTurntable player={player} playing={s.playing} forever={s.forever} jump={armTick}
            song={{ key: hung.key, title: hung.title, colour: hung.colour, coverUrl }}
            style={{ left: c.x - FOOTPRINT.left * cw, top: c.y + cw / 2 - (FOOTPRINT.height / 2) * cw, width: FOOTPRINT.width * cw, height: FOOTPRINT.height * cw }} />
        ) : (
          <>
            {leaving ? (
              <div className="hung leave" style={{ left: 0, top: 0 }}>
                <WallRecord title={leaving.title} label={leaving.colour} playing={false} style={recStyle} />
                <Sleeve url={leavingUrl} name={leaving.title} colour={leaving.colour} className="wall-sleeve" style={{ left: c.x, top: c.y, width: cw, height: cw }} />
              </div>
            ) : null}
            <div className={`hung${leaving ? " enter" : ""}`} key={hung.key}>
              <WallRecord title={hung.title} label={hung.colour} playing={s.playing}
                turntable={{ refs: tt.refs, box: recordBox, handlers: tt.handlers }} style={recStyle} />
              <Sleeve url={coverUrl} name={hung.title} colour={hung.colour} className="wall-sleeve" style={{ left: c.x, top: c.y, width: cw, height: cw }} />
            </div>
            <Tonearm angle={armAngle(progress, !s.playing || !!leaving)} tick={armTick} flash={flashRing} style={recStyle} />

          </>
        )}
        <Shelf player={player} lib={lib} placed={P} onMore={onMore} />
        <StationRack player={player} placed={P} onPlan={onPlan} canPlan={!!lib.graph} />
        {deck3d ? null : (
        <div className="player-card" style={card}>
          <Sleeve url={coverUrl} name={hung.title} colour={hung.colour} className="card-thumb" />
          <div className="card-text">
            <div className="card-title">{name.title}</div>
            <div className="card-artist">{name.artist || (t ? versionLabel(t.version) : "")}</div>
          </div>
          <div className="card-controls">
            <button className="card-btn" onClick={() => player.previous()} aria-label="Previous">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 4L7 12l12 8zM4 4h3v16H4z" fill="currentColor" /></svg>
            </button>
            <button className="card-btn play" onClick={() => void player.togglePlay()} aria-label={s.playing ? "Pause" : "Play"}>
              {s.playing ? (
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" /></svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor" /></svg>
              )}
            </button>
            <button className="card-btn" onClick={() => player.next(false)} aria-label="Next">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4l12 8-12 8zM17 4h3v16h-3z" fill="currentColor" /></svg>
            </button>
            <button className="card-btn heart" onClick={() => player.toggleLike(t)} aria-pressed={liked} aria-label="Like this song">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 20s-7-4.4-9.2-8.6C1.3 8.3 3.1 5 6.4 5c2 0 3.3 1.1 4.1 2.3h3c.8-1.2 2.1-2.3 4.1-2.3 3.3 0 5.1 3.3 3.6 6.4C19 15.6 12 20 12 20z"
                  fill={liked ? "var(--vermilion)" : "none"} stroke={liked ? "var(--vermilion)" : "currentColor"} strokeWidth="1.8" />
              </svg>
            </button>
          </div>
        </div>
        )}
        {children?.(P)}
      </>
    );
  }

  return (
    <main className={`room${picture ? "" : " no-picture"}`} ref={view}>
      {layout}
    </main>
  );
}
