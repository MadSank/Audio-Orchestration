import { useMemo, useState } from "react";
import type { Track } from "../audio/library";
import type { Player } from "../audio/player";
import { norm, sides, songsOf, suggestions } from "../core/versus";

/**
 * Artist vs Artist: two names, then their songs in turn. Suggestions are the artists the song names
 * give ("Artist - Title"); any name can be typed, and finds every song whose name holds it.
 */
export function Versus({ player, tracks, onClose }: { player: Player; tracks: Track[]; onClose: () => void }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const names = useMemo(() => suggestions(tracks).slice(0, 80), [tracks]);
  const both = a.trim() && b.trim() ? sides(tracks, a, b) : null;
  const same = !!norm(a) && norm(a) === norm(b);
  const songs = (x: Track[]) => new Set(x.map((t) => t.group || t.file)).size;
  const why = !a.trim() || !b.trim() ? "Pick two artists." : same ? "Pick two different artists." : both ? "" : "One of them has no songs here (a song with both names counts for neither).";
  return (
    <div className="versus">
      <p className="mono">TWO ARTISTS, THEIR SONGS IN TURN · THROUGH PORTALS WHEN ONE GOES ACROSS</p>
      <datalist id="versus-artists">
        {names.map((n) => (
          <option key={n.name} value={n.name}>{`${n.songs} ${n.songs === 1 ? "song" : "songs"}`}</option>
        ))}
      </datalist>
      <Side label="First artist" value={a} onChange={setA} songs={a.trim() ? (both ? songs(both.a) : songsOf(tracks, a)) : null} />
      <p className="serif versus-vs" aria-hidden="true">vs</p>
      <Side label="Second artist" value={b} onChange={setB} songs={b.trim() ? (both ? songs(both.b) : songsOf(tracks, b)) : null} />
      <p className="mono versus-why" aria-live="polite">{why}</p>
      <div className="versus-actions">
        <button className="word" disabled={!both} onClick={() => player.startVersus(a, b) && onClose()}>
          Play
        </button>
        <button className="word" onClick={onClose}>
          Back
        </button>
      </div>
    </div>
  );
}

function Side({ label, value, onChange, songs }: { label: string; value: string; onChange: (v: string) => void; songs: number | null }) {
  return (
    <label className="versus-side">
      <span className="mono">{label}</span>
      <input list="versus-artists" value={value} onChange={(e) => onChange(e.target.value)} placeholder="An artist" aria-label={label} />
      <span className="mono">{songs == null ? "" : `${songs} ${songs === 1 ? "song" : "songs"}`}</span>
    </label>
  );
}
