import { useCallback, useEffect, useRef, useState } from "react";
import { analyseFile } from "../analysis/client";
import { LocalSource, type SizedSource } from "../web/local";
import { lookOnline } from "../web/online";
import { runQueue } from "../web/queue";
import { IdbStore } from "../web/store";
import { geminiKey, GeminiError, hasConsent, lyricLang, translateLyrics } from "../web/gemini";
import { GeminiPanel } from "./Gemini";
import { LENGTH_TOOLS, LengthPanel, lengthToolsOn } from "./Length";
import { forgetLyrics } from "./Lyrics";
import { bindKeys } from "../audio/keys";
import { loadLibrary, type Library } from "../audio/library";
import { Player } from "../audio/player";
import { canRead, DevSource, FilesSource, FolderSource, pickFolder, rememberedFolder, rememberFolder, type Source } from "../audio/source";
import { CubbyWall } from "./CubbyWall";
import { Room } from "./Room";
import { Keys } from "./Keys";
import { Plan } from "./Plan";
import "./room.css";

const player = new Player();
if (import.meta.env.DEV) (window as unknown as { saicsPlayer: Player }).saicsPlayer = player; // checks from the console, development only
const ONLINE = "saics.online"; // look up covers and lyrics (titles and artists only); on unless turned off
const canPickFolders = typeof window !== "undefined" && "showDirectoryPicker" in window;
if (import.meta.env.DEV) (window as unknown as { saics: Player }).saics = player; // for checking from the console

export function App() {
  const [lib, setLib] = useState<Library | null>(null);
  const [remembered, setRemembered] = useState<FileSystemDirectoryHandle | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(() => localStorage.getItem(ONLINE) !== "false");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const run = useRef(0); // the folder being worked through (a new pick stops the last one)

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
    await runQueue({
      local,
      store: new IdbStore(local.name),
      analyse: (bytes) => analyseFile(bytes),
      online: lookUp ? (file, s) => lookOnline(file, s, (url) => fetch(url)) : null,
      first: () => player.currentFile,
      stopped: () => run.current !== me,
      onSong: () => {
        setProgress(local.progress());
        if (++sinceRefresh >= 12) void refresh(); // new portals between songs
      },
    });
    if (run.current !== me) return;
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

  useEffect(() => bindKeys(player), []);
  const [, setTick] = useState(0);
  const [wall, setWall] = useState(false); // the cubby wall of every song, to the right of the room
  const [panel, setPanel] = useState<"plan" | "keys" | "gemini" | "length" | null>(null);
  const [lengthTools, setLengthTools] = useState(lengthToolsOn); // the new length tools, behind a toggle in "?" // a light panel over the room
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
      setPanel("gemini");
    },
    [translate],
  );
  useEffect(() => {
    const back = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setPanel(null);
      setWall(false);
    };
    window.addEventListener("keydown", back);
    return () => window.removeEventListener("keydown", back);
  }, []);
  useEffect(() => player.on(() => setTick((n) => n + 1)), []); // the wall and panels follow the song

  if (!lib) {
    return (
      <main className="welcome">
        <img className="welcome-picture" src="room/room.jpg" alt="" onError={(e) => void (e.currentTarget.style.display = "none")} />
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
            Find covers and lyrics online. Only each song's title and artist are sent, to LRCLIB and iTunes.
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

  return (
    <div className="shell">
      <div className="stage">
        <div className={`strip${wall ? " at-wall" : ""}`}>
          <div className="panel" inert={wall}>
            <Room player={player} lib={lib} onMore={() => setWall(true)} onPlan={() => setPanel("plan")}
              english={englishState} onEnglish={onEnglish} lyricsVersion={lyricsVersion} />
          </div>
          <div className="panel" inert={!wall}>
            <CubbyWall player={player} lib={lib} active={wall} onBack={() => setWall(false)} />
          </div>
        </div>
      </div>
      {progress && progress.done < progress.total ? (
        <p className="learning mono" role="status">
          Listening to your songs: {progress.done} of {progress.total}
        </p>
      ) : null}
      <button className="gemini-button" onClick={() => (setAsking(null), setPanel(panel === "gemini" ? null : "gemini"))} aria-expanded={panel === "gemini"}>
        Gemini
      </button>
      {lengthTools ? (
        <button className="gemini-button length-button" onClick={() => setPanel(panel === "length" ? null : "length")} aria-expanded={panel === "length"}>
          Length
        </button>
      ) : null}
      <button className="keys-button" onClick={() => setPanel(panel === "keys" ? null : "keys")} aria-expanded={panel === "keys"} aria-label="Keys">?</button>
      {panel ? (
        <aside className={`light-panel${panel !== "plan" ? " short" : ""}`} aria-label={panel === "plan" ? "Plan the Jukebox" : panel === "gemini" ? "Gemini" : panel === "length" ? "Song length" : "Keys"}>
          {panel === "length" ? (
            <>
              <button className="panel-close" onClick={() => setPanel(null)} aria-label="Close">×</button>
              <LengthPanel player={player} />
            </>
          ) : panel === "gemini" ? (
            <>
              <button className="panel-close" onClick={() => setPanel(null)} aria-label="Close">×</button>
              <GeminiPanel
                asking={asking?.title ?? null}
                onClose={() => setPanel(null)}
                onAgree={() => {
                  if (asking) void translate(asking.id);
                  setAsking(null);
                  setPanel(null);
                }}
              />
            </>
          ) : panel === "plan" ? (
            <Plan player={player} tracks={lib.tracks} graph={lib.graph} onClose={() => setPanel(null)} />
          ) : (
            <>
              <button className="panel-close" onClick={() => setPanel(null)} aria-label="Close">×</button>
              <Keys />
              <label className="online-choice">
                <input
                  type="checkbox"
                  checked={lengthTools}
                  onChange={(e) => {
                    setLengthTools(e.currentTarget.checked);
                    localStorage.setItem(LENGTH_TOOLS, String(e.currentTarget.checked));
                  }}
                />
                New: song length. Fit a song to a length and save it, or have it end on time.
              </label>
            </>
          )}
        </aside>
      ) : null}
    </div>
  );
}
