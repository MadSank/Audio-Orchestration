import { useCallback, useEffect, useState } from "react";
import { bindKeys } from "../audio/keys";
import { loadLibrary, type Library } from "../audio/library";
import { Player } from "../audio/player";
import { canRead, DevSource, FolderSource, pickFolder, rememberedFolder, rememberFolder, type Source } from "../audio/source";
import { CubbyWall } from "./CubbyWall";
import { Room } from "./Room";
import { Keys } from "./Keys";
import { Plan } from "./Plan";
import "./room.css";

const player = new Player();
if (import.meta.env.DEV) (window as unknown as { saics: Player }).saics = player; // for checking from the console

export function App() {
  const [lib, setLib] = useState<Library | null>(null);
  const [remembered, setRemembered] = useState<FileSystemDirectoryHandle | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = useCallback(async (source: Source) => {
    setBusy(true);
    setError(null);
    try {
      const l = await loadLibrary(source);
      if (!l.tracks.length) throw new Error("No songs in that folder.");
      player.setLibrary(l);
      setLib(l);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  // First run: a remembered folder, or (in development) the dev server's folder.
  useEffect(() => {
    void (async () => {
      if (import.meta.env.DEV) {
        const r = await fetch("/__music/.saics/library.json", { method: "GET" }).catch(() => null);
        if (r?.ok) return void open(new DevSource());
      }
      const h = await rememberedFolder();
      if (h && (await canRead(h, false))) return void open(new FolderSource(h));
      setRemembered(h);
    })();
  }, [open]);

  useEffect(() => bindKeys(player), []);
  const [, setTick] = useState(0);
  const [wall, setWall] = useState(false); // the cubby wall of every song, to the right of the room
  const [panel, setPanel] = useState<"plan" | "keys" | null>(null); // a light panel over the room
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
          <h1>Pick the music folder</h1>
          <p>The folder your laptop analysed: the one with the hidden .saics folder inside. SAICS only reads it; your songs are never changed.</p>
          <div style={{ display: "flex", gap: 30 }}>
            {remembered ? (
              <button className="word on" disabled={busy} onClick={async () => (await canRead(remembered, true)) && open(new FolderSource(remembered))}>
                Open {remembered.name}
              </button>
            ) : null}
            <button
              className={`word${remembered ? "" : " on"}`}
              disabled={busy}
              onClick={async () => {
                const h = await pickFolder();
                if (!h) return setError("This browser can't open folders. Use Chrome or Edge.");
                await rememberFolder(h);
                void open(new FolderSource(h));
              }}
            >
              {remembered ? "Another folder" : "Choose folder"}
            </button>
          </div>
          <p className="mono" aria-live="polite">{busy ? "READING THE FOLDER…" : (error ?? "")}</p>
          <a className="word" href="../" style={{ fontSize: 18, alignSelf: "flex-start" }}>What SAICS does</a>
        </div>
      </main>
    );
  }

  return (
    <div className="shell">
      <div className="stage">
        <div className={`strip${wall ? " at-wall" : ""}`}>
          <div className="panel" inert={wall}>
            <Room player={player} lib={lib} onMore={() => setWall(true)} onPlan={() => setPanel("plan")} />
          </div>
          <div className="panel" inert={!wall}>
            <CubbyWall player={player} lib={lib} active={wall} onBack={() => setWall(false)} />
          </div>
        </div>
      </div>
      <button className="keys-button" onClick={() => setPanel(panel === "keys" ? null : "keys")} aria-expanded={panel === "keys"} aria-label="Keys">?</button>
      {panel ? (
        <aside className={`light-panel${panel === "keys" ? " short" : ""}`} aria-label={panel === "plan" ? "Plan the Jukebox" : "Keys"}>
          {panel === "plan" ? (
            <Plan player={player} tracks={lib.tracks} graph={lib.graph} onClose={() => setPanel(null)} />
          ) : (
            <>
              <button className="panel-close" onClick={() => setPanel(null)} aria-label="Close">×</button>
              <Keys />
            </>
          )}
        </aside>
      ) : null}
    </div>
  );
}
