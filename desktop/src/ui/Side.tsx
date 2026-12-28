import { useMemo, useState, type ReactNode } from "react";
import { groupTracks, type Track } from "../audio/library";
import { ARC, JUKEBOX, LIKE, RARE, STATIONS, VERSUS, type Player } from "../audio/player";
import type { PortalGraph } from "../core/mixWalk";
import { Keys } from "./Keys";
import { LENGTH_TOOLS, LengthPanel } from "./Length";
import { emptyStation } from "./stations";
import { hiddenSongs } from "../core/hidden";
import { mostPlayed } from "../core/plays";
import { displayName, mainVersion, matchesSearch, versionLabel } from "./names";
import { Plan } from "./Plan";
import { Versus } from "./Versus";

export type SideTab = "crate" | "stations" | "lyrics" | "length" | "keys";
const LABEL: Record<SideTab, string> = { crate: "Crate", stations: "Stations", lyrics: "Lyrics", length: "Length", keys: "Keys" };
const ONLINE = "saics.online"; // look up lyrics (titles and artists only); on unless turned off

/**
 * The side panel: the Crate (every song, searchable), the Stations, Lyrics (the visitor's Gemini key),
 * Length (Fit to length and End on time, when switched on), and the keys with the two settings.
 */
export function Side({ player, tracks, graph, current, tab, onTab, lyrics, lengthTools, onLengthTools, folder, onFolder }: {
  player: Player; tracks: Track[]; graph: PortalGraph | null; current: Track | null;
  tab: SideTab; onTab: (t: SideTab) => void; lyrics: ReactNode; lengthTools: boolean; onLengthTools: (on: boolean) => void;
  folder: string; onFolder: () => Promise<string | null>;
}) {
  const tabs: SideTab[] = ["crate", "stations", "lyrics", ...(lengthTools ? (["length"] as SideTab[]) : []), "keys"];
  const shown = tabs.includes(tab) ? tab : "crate";
  return (
    <aside className="side" aria-label="Library">
      <nav className="side-head">
        {tabs.map((t) => (
          <button key={t} className={`word${shown === t ? " on" : ""}`} onClick={() => onTab(t)} aria-pressed={shown === t}>
            {LABEL[t]}
          </button>
        ))}
      </nav>
      <div className="side-body">
        {shown === "crate" ? <Crate player={player} tracks={tracks} current={current} experiments={lengthTools} /> : null}
        {shown === "stations" ? <Stations player={player} tracks={tracks} graph={graph} experiments={lengthTools} /> : null}
        {shown === "lyrics" ? <div className="side-tool">{lyrics}</div> : null}
        {shown === "length" ? <div className="side-tool"><LengthPanel player={player} /></div> : null}
        {shown === "keys" ? <Settings lengthTools={lengthTools} onLengthTools={onLengthTools} folder={folder} onFolder={onFolder} /> : null}
      </div>
    </aside>
  );
}

function Settings({ lengthTools, onLengthTools, folder, onFolder }: {
  lengthTools: boolean; onLengthTools: (on: boolean) => void; folder: string; onFolder: () => Promise<string | null>;
}) {
  const [note, setNote] = useState<string | null>(null);
  const [online, setOnline] = useState(() => localStorage.getItem(ONLINE) !== "false");
  return (
    <div className="side-tool">
      <Keys experiments={lengthTools} />
      <div className="folder">
        <p>Your music folder is {folder}. Another one stops the song playing.</p>
        <button className="word" onClick={() => void onFolder().then(setNote)}>Another folder</button>
        <p role="status">{note}</p>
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
        Find lyrics online, from the next time a folder is opened. Only each song's title and artist are sent, to LRCLIB.
      </label>
      <label className="online-choice">
        <input
          type="checkbox"
          checked={lengthTools}
          onChange={(e) => {
            localStorage.setItem(LENGTH_TOOLS, String(e.currentTarget.checked));
            onLengthTools(e.currentTarget.checked);
          }}
        />
        New: experiments. Fit a song to a length and save it, have it end on time, and the Tempo arc station.
      </label>
    </div>
  );
}

function Crate({ player, tracks, current, experiments }: { player: Player; tracks: Track[]; current: Track | null; experiments: boolean }) {
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState<"just" | "most" | "hidden" | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const groups = useMemo(() => groupTracks(tracks), [tracks]);
  const shown = useMemo(() => groups.filter((g) => matchesSearch(g, q)), [groups, q]);
  return (
    <>
      <p className="mono">{groups.length} SONGS · {tracks.length} VERSIONS</p>
      <div className="crate-modes">
        <button className={`word${player.shuffle ? " on" : ""}`} onClick={() => player.toggleShuffle()} aria-pressed={player.shuffle}
          title={player.shuffle ? "Shuffle on: songs follow each other through portals, in a random order (S)" : "In order: the crate's order, each song played whole (S)"}>
          {player.shuffle ? "Shuffle" : "In order"}
        </button>
        {experiments ? (
          <>
            <button className={`word${recent === "just" ? " on" : ""}`} onClick={() => setRecent(recent === "just" ? null : "just")} aria-pressed={recent === "just"} title="New: the last 20 songs you heard, newest first">
              Just played
            </button>
            <button className={`word${recent === "most" ? " on" : ""}`} onClick={() => setRecent(recent === "most" ? null : "most")} aria-pressed={recent === "most"} title="New: the 15 songs you played most on this PC">
              Most played
            </button>
            <button className={`word${recent === "hidden" ? " on" : ""}`} onClick={() => setRecent(recent === "hidden" ? null : "hidden")} aria-pressed={recent === "hidden"} title="New: the songs you marked Not again; bring any of them back">
              Hidden
            </button>
          </>
        ) : null}
      </div>
      {experiments && recent === "just" ? <JustPlayed player={player} tracks={tracks} /> : null}
      {experiments && recent === "most" ? <MostPlayed player={player} tracks={tracks} /> : null}
      {experiments && recent === "hidden" ? <HiddenSongs player={player} tracks={tracks} /> : null}
      <label className="search">
        <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="6" fill="none" stroke="var(--vermilion)" strokeWidth="2" />
          <path d="M13 13l5 5" stroke="var(--vermilion)" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search songs" aria-label="Search songs" />
      </label>
      {shown.map((g) => {
        const main = mainVersion(g);
        const analysed = g.versions.some((v) => v.id);
        const playingHere = g.versions.some((v) => v === current);
        const n = g.versions.length;
        return (
          <div key={g.id} className="crate-item">
            {experiments ? (
              <span className="row-words">
                <button className="word" onClick={() => player.startLike(main)} disabled={!analysed} title="New: a station of songs like this one">Like this</button>
                <button className="word" onClick={() => player.playNext(main)} title="New: play this song next">Next</button>
              </span>
            ) : null}
            <button className="row" onClick={() => (n > 1 ? setOpen(open === g.id ? null : g.id) : player.playTrack(main))} aria-expanded={n > 1 ? open === g.id : undefined}>
              <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r="21" fill="var(--vinyl)" stroke="var(--groove)" />
                <circle cx="22" cy="22" r="8" fill={playingHere ? "var(--vermilion)" : analysed ? "var(--paper-dim)" : "var(--unread)"} />
              </svg>
              <span>
                <div className="row-title">{displayName(g.name || main.title).title}</div>
                <div className={`row-note${analysed ? "" : " unread"}`}>{analysed ? (n > 1 ? `${n} versions` : versionLabel(main.version)) : "Not analysed: plays straight through"}</div>
              </span>
            </button>
            {open === g.id
              ? g.versions.map((v) => (
                  <button key={v.file} className="version" onClick={() => player.playTrack(v)} title={v.file}>
                    <div className="row-title" style={{ fontSize: 16 }}>{versionLabel(v.version)}</div>
                    <div className="row-note">{v.title}</div>
                  </button>
                ))
              : null}
          </div>
        );
      })}
    </>
  );
}

function Stations({ player, tracks, graph, experiments }: { player: Player; tracks: Track[]; graph: PortalGraph | null; experiments: boolean }) {
  const s = player.state();
  const [planning, setPlanning] = useState(false);
  const [arc, setArc] = useState(false);
  const [few, setFew] = useState(false); // too few songs for an arc
  const [versus, setVersus] = useState(false);
  if (versus) return <Versus player={player} tracks={tracks} onClose={() => setVersus(false)} />;
  if (planning) return <Plan player={player} tracks={tracks} graph={graph} onClose={() => setPlanning(false)} />;
  const empty = emptyStation(s.station, tracks, player.liked);
  return (
    <div className="stations">
      <p className="mono">EVERY SONG, ONE LONG WALK THROUGH PORTALS · THE JUKEBOX PLAYS YOUR PINNED SONGS IN THEIR TURN</p>
      {empty ? <p role="status">{empty}</p> : null}
      {STATIONS.map((name, i) => (i === ARC || i === RARE || i === LIKE) && !experiments ? null : (
        <button key={name} className={`word${s.station === name ? " on" : ""}`} onClick={() => (i === JUKEBOX ? setPlanning(true) : i === VERSUS ? setVersus(true) : i === ARC ? setArc(!arc) : i === LIKE ? player.startLike() : player.startStation(i))}
          disabled={((i === JUKEBOX || i === ARC) && !graph) || (i === LIKE && !(s.bpm > 0))}>
          {name}
        </button>
      ))}
      {arc && experiments ? (
        <p className="arc-lengths">
          <span>New, Tempo arc: calm, then lively, then calm again, over</span>
          {[30, 60, 90].map((m) => (
            <button key={m} className="word" onClick={() => (player.startArc(m) ? setArc(false) : setFew(true))}>{m} min</button>
          ))}
        </p>
      ) : null}
      {arc && experiments && few ? <p role="status">It needs at least four analysed songs.</p> : null}
    </div>
  );
}

/** Just played (Round 4 experiment): the last songs heard, newest first; a tap plays one again. */
function JustPlayed({ player, tracks }: { player: Player; tracks: Track[] }) {
  const byFile = useMemo(() => new Map(tracks.map((t) => [t.file, t])), [tracks]);
  const rows = player.justPlayed.map((h) => ({ h, t: byFile.get(h.file) })).filter((r): r is { h: typeof r.h; t: Track } => !!r.t);
  if (!rows.length) return <p className="mono">Nothing yet: a song joins after 30 s.</p>;
  return (
    <div className="just-played">
      {rows.map(({ h, t }) => {
        const n = displayName(t.title);
        return (
          <button key={h.file} className="row" onClick={() => player.playTrack(t)}>
            <span>
              <div className="row-title">{n.title}</div>
              <div className="row-note">{[n.artist, versionLabel(t.version), ago(h.at)].filter(Boolean).join(", ")}</div>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function ago(at: number): string {
  const m = Math.round((Date.now() - at) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const hrs = Math.round(m / 60);
  return hrs < 24 ? `${hrs} h ago` : `${Math.round(hrs / 24)} d ago`;
}

/** Most played (Round 4 experiment): the 15 songs played most on this PC; a tap plays the song (its original). */
function MostPlayed({ player, tracks }: { player: Player; tracks: Track[] }) {
  const rows = useMemo(() => {
    const byKey = new Map<string, Track>();
    for (const t of tracks) {
      const k = t.group || t.file;
      const had = byKey.get(k);
      if (!had || (t.version === "original" && had.version !== "original")) byKey.set(k, t);
    }
    return mostPlayed(player.plays(), 40).map(([k, n]) => ({ k, n, t: byKey.get(k) })).filter((r): r is { k: string; n: number; t: Track } => !!r.t).slice(0, 15);
  }, [player, tracks]);
  if (!rows.length) return <p className="mono">Nothing yet: a song counts after 30 s.</p>;
  return (
    <div className="just-played">
      {rows.map(({ k, n, t }) => {
        const name = displayName(t.title);
        return (
          <button key={k} className="row" onClick={() => player.playTrack(t)}>
            <span>
              <div className="row-title">{name.title}</div>
              <div className="row-note">{[name.artist, n === 1 ? "1 play" : `${n} plays`].filter(Boolean).join(", ")}</div>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Not again's list (Round 4 experiment): the hidden songs; a tap brings one back to stations and the walk. */
function HiddenSongs({ player, tracks }: { player: Player; tracks: Track[] }) {
  const rows = hiddenSongs(tracks, player.notAgainSongs);
  if (!rows.length) return <p className="mono">Nothing hidden. "Not again" on Now Playing hides a song.</p>;
  return (
    <div className="just-played">
      {rows.map((t) => {
        const name = displayName(t.title);
        return (
          <button key={t.file} className="row" onClick={() => player.toggleNotAgain(t)} title="Let stations and the walk play this song again">
            <span>
              <div className="row-title">{name.title}</div>
              <div className="row-note">{[name.artist, "Bring back"].filter(Boolean).join(", ")}</div>
            </span>
          </button>
        );
      })}
    </div>
  );
}
