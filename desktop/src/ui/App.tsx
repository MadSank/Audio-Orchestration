import { arcTime } from "../core/arc";
import { songKey } from "../core/hidden";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { analyseFile } from "../analysis/client";
import { LocalSource, type SizedSource } from "../web/local";
import { lookLyrics } from "../web/online";
import { runQueue } from "../web/queue";
import { IdbStore } from "../web/store";
import { geminiKey, GeminiError, hasConsent, lyricLang, translateLyrics } from "../web/gemini";
import { GeminiPanel, LyricsLock } from "./Gemini";
import { lengthToolsOn } from "./Length";
import { bindKeys, bindRoadKey } from "../audio/keys";
import { loadLibrary, type Library } from "../audio/library";
import { Player, type PlayerEvent } from "../audio/player";
import { canRead, DevSource, FilesSource, FolderSource, pickFolder, rememberedFolder, rememberFolder, type Source } from "../audio/source";
import { displayName, speedLabel, versionLabel } from "./names";
import { bodyOpacity, copyOpacity, Grip, incomingStyle, landed, lensOpacity, obiShift, outgoingStyle, useCrossing, type Crossing } from "./Portal";
import { changeFolder } from "./folder";
import { forgetLyrics, Lyrics } from "./Lyrics";
import { modeLabel, nextMode, type LyricKind, type LyricMode } from "../core/lrc";

/** The lyrics toggle remembered between visits; the old on/off setting reads as Original. */
function storedLyricMode(): LyricMode {
  const v = localStorage.getItem("saics.lyrics");
  return v === "off" || v === "roman" || v === "en" ? v : "orig";
}
import { Record } from "./Record";
import { calm, RoadView } from "./RoadView";
import { Shine } from "./Shine";
import { Side, type SideTab } from "./Side";
import { Arm, useTurntable } from "./Turntable";

const player = new Player();
if (import.meta.env.DEV) (window as unknown as { saics: Player }).saics = player; // for checking from the console
const ONLINE = "saics.online"; // look up lyrics (titles and artists only); on unless turned off
const canPickFolders = typeof window !== "undefined" && "showDirectoryPicker" in window;

export function App() {
  const [lib, setLib] = useState<Library | null>(null);
  const [remembered, setRemembered] = useState<FileSystemDirectoryHandle | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(() => localStorage.getItem(ONLINE) !== "false");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [deaf, setDeaf] = useState(false); // the listening model could not be downloaded
  const run = useRef(0); // the folder being worked through (a new pick stops the last one)
  const [tab, setTab] = useState<SideTab>("crate");
  const [lengthTools, setLengthTools] = useState(lengthToolsOn);
  const experimentsRef = useRef(lengthTools);
  experimentsRef.current = lengthTools;
  const [, setTick] = useState(0);
  const [finger, setFinger] = useState<{ key: number; inMs: number; dir: -1 | 1 } | null>(null);
  const [crossing, setCrossing] = useState<Crossing | null>(null);
  const endCrossing = useCallback(() => setCrossing(null), []);
  const { p, frame } = useCrossing(crossing, endCrossing);
  const shownTitle = useRef("SAICS"); // what the record says now: the song a crossing starts from
  const recordBox = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 800, left: 0, top: 0 });
  const [flash, setFlash] = useState<string | null>(null);
  const tt = useTurntable(player, recordBox, !!crossing);
  const eject = useRef(tt.eject);
  eject.current = tt.eject;
  const flashTimer = useRef(0);
  const [lyricMode, setLyricMode] = useState<LyricMode>(() => storedLyricMode());
  // The road, with the record as its sun, or the record alone. Remembered; less motion starts with the record.
  const [road, setRoad] = useState(() => (localStorage.getItem("saics.view") ?? (calm() ? "record" : "road")) === "road");
  const toggleRoad = useCallback(() => setRoad((r) => (localStorage.setItem("saics.view", r ? "record" : "road"), !r)), []);
  useEffect(() => bindRoadKey(toggleRoad), [toggleRoad]);
  const [lyricKinds, setLyricKinds] = useState<ReadonlySet<LyricKind>>(new Set());
  const cycleLyrics = () =>
    setLyricMode((m) => {
      const next = m === "off" ? "orig" : nextMode(m, lyricKinds);
      localStorage.setItem("saics.lyrics", next);
      return next;
    });

  /** A plain folder: analyse it here in the background, refreshing the library as songs land. */
  const learn = useCallback(async (local: LocalSource, lookUp: boolean) => {
    const me = ++run.current;
    let sinceRefresh = 0;
    const refresh = async () => {
      if (player.inJukebox) return; // the Jukebox plans on the library it started with
      const l = await loadLibrary(local);
      if (run.current !== me || !player.refreshLibrary(l)) return; // the Jukebox may have started meanwhile
      setLib(l);
      sinceRefresh = 0;
    };
    setProgress(local.progress());
    const ready = await runQueue({
      local,
      store: new IdbStore(local.name),
      analyse: (bytes) => analyseFile(bytes),
      online: lookUp ? (file, s) => lookLyrics(file, s, (url, headers) => fetch(url, { headers })) : null,
      first: () => player.currentFile,
      stopped: () => run.current !== me,
      onSong: (e) => {
        setProgress(local.progress());
        if (e.lyrics) {
          forgetLyrics(e.id); // it may be the one playing, looked at before its lyrics were found
          setLyricsVersion((v) => v + 1);
        }
        if (++sinceRefresh >= 12) void refresh(); // new portals between songs
      },
    });
    if (run.current !== me) return;
    setDeaf(!ready);
    await refresh();
    setProgress(null);
  }, []);

  const open = useCallback(async (base: Source) => {
    setBusy(true);
    setError(null);
    try {
      let source = base;
      let local: LocalSource | null = null;
      // A folder the PC analysed has .saics/library.json; any other folder is analysed here.
      if (!(await base.text(".saics/library.json").catch(() => null)) && "size" in base) {
        local = new LocalSource(base as SizedSource, new IdbStore(base.name));
        await local.scan();
        source = local;
      }
      const l = await loadLibrary(source);
      if (!l.tracks.length) throw new Error("No songs in that folder.");
      player.setLibrary(l);
      setLib(l);
      if (local) void learn(local, localStorage.getItem(ONLINE) !== "false");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [learn]);

  // First run: a remembered folder, or (in development) the dev server's folder.
  useEffect(() => {
    void (async () => {
      if (import.meta.env.DEV) {
        const r = await fetch("/__music/.saics/library.json", { method: "GET" }).catch(() => null);
        if (r?.ok) return void open(new DevSource(new URLSearchParams(location.search).has("plain")));
      }
      const h = await rememberedFolder();
      if (h && (await canRead(h, false))) return void open(new FolderSource(h));
      setRemembered(h);
    })();
  }, [open]);

  useEffect(() => bindKeys(player, () => experimentsRef.current), []);
  // Gemini lyrics: the song waiting for a key or consent, and each song's state while translating.
  const [asking, setAsking] = useState<{ id: string; title: string } | null>(null);
  const [english, setEnglish] = useState<Record<string, string>>({});
  const [lyricsVersion, setLyricsVersion] = useState(0);
  const translate = useCallback(async (id: string) => {
    const local = lib?.source instanceof LocalSource ? lib.source : null;
    const lrc = local?.entryById(id)?.lyrics;
    const key = geminiKey();
    if (!local || !lrc || !key) return;
    setEnglish((m) => ({ ...m, [id]: "working" }));
    try {
      const out = await translateLyrics(lrc, key, (url, init) => fetch(url, init));
      await local.saveExtras(id, out.roman, out.en);
      forgetLyrics(id);
      setLyricsVersion((v) => v + 1);
      setEnglish((m) => ({ ...m, [id]: "" }));
    } catch (e) {
      setEnglish((m) => ({ ...m, [id]: e instanceof GeminiError ? e.message : "Gemini couldn't translate this song." }));
    }
  }, [lib]);
  const englishState = useCallback(
    (id: string): string | null => {
      if (!(lib?.source instanceof LocalSource)) return null; // a PC folder brings its own
      const lrc = lib.source.entryById(id)?.lyrics;
      if (!lrc || !lyricLang(lrc)) return null;
      if (english[id] !== undefined) return english[id] || null;
      return geminiKey() ? "ready" : "locked";
    },
    [lib, english],
  );
  const onEnglish = useCallback(
    (id: string, title: string) => {
      if (geminiKey() && hasConsent()) return void translate(id);
      setAsking({ id, title });
      setTab("lyrics");
    },
    [translate],
  );

  // The record's size and place: the crossing's keyframes are in the phone's units (record = 520).
  useEffect(() => {
    const el = recordBox.current;
    if (!el) return;
    const measure = () => setBox({ w: el.offsetWidth, left: el.offsetLeft, top: el.offsetTop });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.parentElement) ro.observe(el.parentElement); // its place moves when the panel resizes
    measure();
    return () => ro.disconnect();
  }, [lib]);

  useEffect(
    () =>
      player.on((e: PlayerEvent | null) => {
        setTick((t) => t + 1);
        if (!e) return;
        if (e.type === "jump-soon") setFinger((f) => ({ key: (f?.key ?? 0) + 1, inMs: e.inMs, dir: e.dir }));
        if (e.type === "portal" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
          if (e.kind === "portal") eject.current();
          setCrossing({ from: shownTitle.current, to: displayName(e.title).title, pair: e.pair, start: performance.now() });
        }
        if (e.type === "error") {
          setFlash(e.message);
          clearTimeout(flashTimer.current);
          flashTimer.current = window.setTimeout(() => setFlash(null), 4000);
        }
      }),
    [],
  );
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 500); // the position readout
    return () => clearInterval(id);
  }, []);

  if (!lib) {
    return (
      <main className="welcome">
        <div className="welcome-scene road" aria-hidden="true">
          <div className="welcome-sun"><Record title="SAICS" playing /></div>
          <RoadView player={null} up />
        </div>
        <div className="welcome-inner">
          <h1>Pick your music folder</h1>
          <p>SAICS listens to every song once, here in your browser, then plays them as endless loops and mixes. Your songs never leave this computer and are never changed.</p>
          <div style={{ display: "flex", gap: 30, flexWrap: "wrap" }}>
            {remembered ? (
              <button
                className="word on"
                disabled={busy}
                onClick={async () => {
                  // Saying no to the browser's question, or a prompt that fails, must say so: not nothing.
                  if (await canRead(remembered, true).catch(() => false)) void open(new FolderSource(remembered));
                  else setError(`SAICS needs to read ${remembered.name}. Choose Open again and allow it, or choose another folder.`);
                }}
              >
                Open {remembered.name}
              </button>
            ) : null}
            {canPickFolders ? (
              <button
                className={`word${remembered ? "" : " on"}`}
                disabled={busy}
                onClick={async () => {
                  const h = await pickFolder();
                  if (!h) return;
                  await rememberFolder(h).catch(() => undefined); // not remembered: still opened now
                  void open(new FolderSource(h));
                }}
              >
                {remembered ? "Another folder" : "Choose folder"}
              </button>
            ) : (
              <label className="word on" style={{ cursor: "pointer" }}>
                Choose folder
                <input
                  type="file"
                  multiple
                  hidden
                  disabled={busy}
                  {...{ webkitdirectory: "" }}
                  onChange={(e) => {
                    const files = e.currentTarget.files;
                    if (files?.length) void open(new FilesSource(files));
                    e.currentTarget.value = ""; // choosing the same folder again must work after an error
                  }}
                />
              </label>
            )}
          </div>
          <label className="online-choice">
            <input
              type="checkbox"
              checked={online}
              onChange={(e) => {
                setOnline(e.currentTarget.checked);
                localStorage.setItem(ONLINE, String(e.currentTarget.checked));
              }}
            />
            Find lyrics online. Only each song's title and artist are sent, to LRCLIB.
          </label>
          <p className="mono" aria-live="polite">{busy ? "READING THE FOLDER…" : (error ?? "")}</p>
          <p className="welcome-links">
            <a className="word" href="../">What SAICS does</a>
            <a className="word" href="privacy.html">Privacy</a>
          </p>
        </div>
      </main>
    );
  }

  const s = player.state();
  const t = s.track;
  const name = t ? displayName(t.groupName && t.version !== "original" ? t.groupName : t.title) : { title: "SAICS", artist: "" };
  if (!crossing) shownTitle.current = name.title;
  const u = box.w / 520;
  const k = box.w / 600; // the record's own units
  // The finger comes down from the top, clear of the tonearm, meets the record up and to the right
  // and pushes it round: back (anticlockwise) for a jump back, on for a jump ahead. Its push lands
  // on the downbeat the sound jumps on.
  const touch = (-30 * Math.PI) / 180;
  const reach = (-72 * Math.PI) / 180; // the way the arm goes, off the top of the screen
  const fingerStyle = finger
    ? ({
        width: box.w * 0.39,
        left: box.left + (300 + 230 * Math.cos(touch)) * k - box.w * 0.39 * 0.12,
        top: box.top + (300 + 230 * Math.sin(touch)) * k - box.w * 0.39 * (1125 / 537) * 0.03,
        "--px": `${finger.dir * -Math.sin(touch) * 44 * k}px`,
        "--py": `${finger.dir * Math.cos(touch) * 44 * k}px`,
        "--ox": `${Math.cos(reach) * 1100 * k}px`,
        "--oy": `${Math.sin(reach) * 1100 * k}px`,
        animationDelay: `${Math.round(finger.inMs - 720)}ms`,
      } as CSSProperties)
    : undefined;
  const armOpacity = crossing ? (p < 0.08 ? 1 - p / 0.08 : p > 0.84 ? (p - 0.84) / 0.16 : 0) : 1;
  const status =
    flash ??
    (s.loading ? "Loading…"
      : s.next ? `${s.next.kind === "portal" ? "Portal" : s.next.kind === "back" ? "Back" : "Cut"} in ${s.next.inBars} ${s.next.inBars === 1 ? "bar" : "bars"}: ${displayName(s.next.title).title}`
      : t && s.jumpPoints == null ? "Not analysed · plays straight through"
      : s.forever && s.jumpPoints === 0 ? "Forever · no loop points in this song"
      : s.upNext ? `Up next: ${displayName(s.upNext).title}${s.upNextMore ? ` (and ${s.upNextMore} more)` : ""}`
      : s.jukebox ? `Jukebox · slot ${s.jukebox.slot} · ${s.forever ? "Forever" : `play ${Math.min(s.jukebox.done + 1, s.jukebox.completions)} of ${s.jukebox.completions}`}`
      : s.like ? `More like ${displayName(s.like).title}`
      : s.arc ? `Tempo arc · ${s.arc.bpm} BPM · ${arcTime(s.arc.played, s.arc.minutes)}`
      : s.versus ? `${s.versus.a} vs ${s.versus.b}${s.forever ? ` · Forever · ${s.jumps} ${s.jumps === 1 ? "jump" : "jumps"}` : ""}`
      : s.forever ? `Forever · ${s.jumps} ${s.jumps === 1 ? "jump" : "jumps"}`
      : s.station ?? "");

  return (
    <div className="shell">
      <main className={`np${road ? " road" : ""}`}>
        <div className="np-record" ref={recordBox} style={crossing ? outgoingStyle(p, u) : undefined}
          role="slider" tabIndex={0} aria-label="Place in the song: turn the record" aria-valuemin={0} {...tt.handlers}>
          <Shine player={player} needle={tt.needle} />
          <Record title={crossing ? crossing.from : name.title} playing={s.playing} turntable={tt.refs} />
          {crossing ? <Grip which="out" p={p} u={u} frame={frame} /> : null}
        </div>
        {crossing ? (
          <>
            <div className="np-record incoming" style={incomingStyle(p, u)}>
              <Shine />
              <Record title={crossing.to} playing={s.playing} />
              <Grip which="in" p={p} u={u} frame={frame} />
            </div>
            <svg className="lens" viewBox="0 0 390 600" aria-hidden="true"
              style={{ left: box.left + 190 * u, top: box.top - 44 * u, width: 390 * u, height: 600 * u, opacity: lensOpacity(p) }}>
              <defs><clipPath id="lens"><circle cx="110" cy="170" r="190" /></clipPath></defs>
              <circle cx="280" cy="390" r="190" fill="var(--vermilion)" clipPath="url(#lens)" />
            </svg>
          </>
        ) : null}
        <Arm refs={tt.refs} style={{ left: box.left, top: box.top, width: box.w, height: box.w }} lifted={1 - armOpacity} />
        <RoadView player={player} up={road && !crossing} hand={tt.hand} />
        {finger ? <img key={finger.key} className="finger go" src="hand/hand1.webp" alt="" style={fingerStyle} /> : null}
        <button className="heart" onClick={() => player.toggleLike(t)} aria-pressed={!!t && player.liked.has(t.file)} aria-label="Like this song">
          <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 20.5C4.8 15.6 2.4 12.3 2.4 8.7 2.4 5.9 4.5 3.9 7 3.9c2.1 0 4 1.1 5 3 1-1.9 2.9-3 5-3 2.5 0 4.6 2 4.6 4.8 0 3.6-2.4 6.9-9.6 11.8z" strokeLinejoin="round"
              fill={t && player.liked.has(t.file) ? "var(--vermilion)" : "none"} stroke={t && player.liked.has(t.file) ? "var(--vermilion)" : "var(--paper)"} strokeWidth="1.8" />
          </svg>
        </button>
        <div className="np-text" style={{ opacity: crossing ? bodyOpacity(p) : 1 }}>
          <h1 className="np-title">{name.title}</h1>
          <div className="np-sub">{[name.artist, t ? versionLabel(t.version) : "", t && s.speed.name !== "Normal" ? speedLabel(s.speed) : ""].filter(Boolean).join(" · ") || "Pick a song or a station"}</div>
          {lyricMode !== "off" && !crossing ? (
            <Lyrics trackId={t?.id || null} position={() => player.position()} source={lib.source} mode={lyricMode} onKinds={setLyricKinds} version={lyricsVersion} />
          ) : null}
          {lyricMode !== "off" && !crossing && t?.id && lyricKinds.has("orig") && !lyricKinds.has("en") && englishState(t.id) ? (
            <LyricsLock state={englishState(t.id)!} onOpen={() => onEnglish(t.id, name.title)} />
          ) : null}
          <div className="mono" ref={(e) => void (tt.refs.time = e)} />
          <div className="mono status" aria-live="polite">{status}</div>
          {deaf ? (
            <div className="mono note" role="status">
              SAICS COULDN’T DOWNLOAD THE PART THAT LISTENS TO SONGS. GO ONLINE AND LOAD THIS PAGE AGAIN. UNTIL THEN, NEW SONGS PLAY STRAIGHT THROUGH.
            </div>
          ) : null}
          <div className="np-words">
            <button className={`word${s.forever ? " on" : ""}`} onClick={() => player.toggleForever()} aria-pressed={s.forever}>
              Forever
            </button>
            <button className={`word${s.speed.name !== "Normal" ? " on" : ""}`} onClick={() => player.cycleSpeed()} aria-pressed={s.speed.name !== "Normal"}
              title="Speed: Normal, Slowed, Sped up, Nightcore, made from the song itself and fitted to its tempo (V)">
              {speedLabel(s.speed)}
            </button>
            {lengthTools && t ? (
              <button className="word" onClick={() => player.toggleNotAgain(t)}
                title={player.notAgainSongs.has(songKey(t)) ? "Let stations and the walk play this song again" : "New: keep this song out of stations and the walk (it stays in the Crate), and move on"}>
                {player.notAgainSongs.has(songKey(t)) ? "Bring back" : "Not again"}
              </button>
            ) : null}
            <button className={`word${lyricMode !== "off" ? " on" : ""}`} aria-pressed={lyricMode !== "off"} onClick={cycleLyrics}>
              {modeLabel(lyricMode)}
            </button>
            <button className={`word${road ? " on" : ""}`} aria-pressed={road} onClick={toggleRoad} title="Ride through the song: every line is a beat, every gate a jump (R)">
              Road
            </button>
            <button className="word" disabled title="Vinyl comes to the PC next">
              Vinyl
            </button>
          </div>
          <div className="transport">
            <button className="skip" onClick={() => player.previous()} aria-label="Previous">
              <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 4L7 12l12 8zM4 4h3v16H4z" fill="currentColor" /></svg>
            </button>
            <button className="round" onClick={() => void player.togglePlay()} aria-label={s.playing ? "Pause" : "Play"}>
              {s.playing ? (
                <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" /></svg>
              ) : (
                <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor" /></svg>
              )}
            </button>
            <button className="skip" onClick={() => player.next(false)} aria-label="Next">
              <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4l12 8-12 8zM17 4h3v16h-3z" fill="currentColor" /></svg>
            </button>
          </div>
        </div>
        {crossing ? (
          <div className="crossing" style={{ opacity: copyOpacity(p) }} aria-live="polite">
            <div className="cross-from serif">{crossing.from}</div>
            <div className="cross-to serif">{crossing.to}</div>
            <div className="cross-copy">
              <div className="serif" style={{ fontSize: 44 }}>{crossing.pair ? "Same beat. New song." : "New song."}</div>
              {crossing.pair ? <div className="np-sub">{crossing.pair.replace("→", "into")}, on the downbeat</div> : null}
            </div>
          </div>
        ) : null}
        {progress && progress.done < progress.total ? (
          <p className="learning mono" role="status">
            LISTENING TO YOUR SONGS: {progress.done} OF {progress.total}
          </p>
        ) : null}
      </main>
      <Side player={player} tracks={lib.tracks} graph={lib.graph} current={t} tab={tab} onTab={(x) => (x !== "lyrics" && setAsking(null), setTab(x))}
        lengthTools={lengthTools} onLengthTools={setLengthTools} folder={lib.source.name}
        onFolder={() => changeFolder({ canPick: canPickFolders, pick: pickFolder, remember: rememberFolder, reload: () => location.reload() })}
        lyrics={
          <GeminiPanel
            asking={asking?.title ?? null}
            onClose={() => (setAsking(null), setTab("crate"))}
            onAgree={() => {
              if (asking) void translate(asking.id);
              setAsking(null);
            }}
          />
        } />
      <aside className="obi" aria-hidden="true" style={crossing ? { transform: `translateX(${obiShift(p, u)}px)` } : undefined}>
        <div className="obi-title">{crossing ? (landed(p) ? crossing.to : crossing.from) : name.title}</div>
        <div className="mono">
          {s.bpm ? Math.round(s.bpm) : ""}
          <br />
          {s.camelot}
        </div>
      </aside>
    </div>
  );
}
