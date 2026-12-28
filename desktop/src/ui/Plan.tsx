import { useEffect, useMemo, useState } from "react";
import type { JukeboxSlot } from "../core/jukebox";
import type { PortalGraph } from "../core/mixWalk";
import { groupTracks, type Track } from "../audio/library";
import type { Player } from "../audio/player";
import { canStart, displayName, mainVersion, matchesSearch, unshownPins } from "./names";

/** Planned Jukebox: pin songs to their turn in the queue; the songs between are chosen to flow. */
export function Plan({ player, tracks, graph, onClose }: { player: Player; tracks: Track[]; graph: PortalGraph | null; onClose: () => void }) {
  const s = player.state();
  const live = s.jukebox;
  const [pins, setPins] = useState<Map<number, string>>(() => player.jukeboxSaved().pins); // slot -> file
  const [completions, setCompletions] = useState(() => live?.completions ?? player.jukeboxSaved().completions);
  const [rows, setRows] = useState<JukeboxSlot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const byId = useMemo(() => new Map(tracks.filter((t) => t.id).map((t) => [t.id, t])), [tracks]);
  const groups = useMemo(() => groupTracks(tracks).filter((g) => g.versions.some((v) => v.id)), [tracks]);

  // Re-plan on every change (not while it plays: then the live plan shows, and edits apply with Re-plan).
  useEffect(() => {
    if (live) return;
    if (!pins.size) {
      setRows([]);
      setError(null);
      return;
    }
    let on = true;
    const timer = window.setTimeout(() => {
      player.planJukebox(pins, completions).then(
        (p) => on && (setRows(p.slots), setError(null)),
        (e) => on && setError(e instanceof Error ? e.message : String(e)),
      );
    }, 120);
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [pins, completions, live, player]);

  const nowSlot = live?.slot ?? 0;
  const shown = live ? (live.plan?.slots ?? []) : rows;
  const fileOf = (id: string) => byId.get(id)?.file;
  const slotOf = (file: string) => [...pins].find(([, f]) => f === file)?.[0];
  const byFile = useMemo(() => new Map(tracks.map((t) => [t.file, t])), [tracks]);
  // Pins the rows can't show (refused, or waiting for Re-plan), so that they can be seen and taken off.
  const waiting = live || error ? unshownPins(pins, shown, (f) => byFile.get(f)?.id, nowSlot) : [];
  const unpin = (file: string) => setPins((p) => new Map([...p].filter(([, f]) => f !== file)));

  const found = useMemo(() => (q.trim() ? groups.filter((g) => matchesSearch(g, q)).slice(0, 14) : []), [groups, q]);

  function move(file: string, by: number) {
    setPins((p) => {
      const me = slotOf(file);
      if (me == null) return p;
      const others = new Set([...p].filter(([, f]) => f !== file).map(([slot]) => slot));
      let slot = me;
      // Skip slots next to another pin: pinned songs need a song between them.
      do slot += by;
      while (slot >= 1 && (others.has(slot) || others.has(slot - 1) || others.has(slot + 1)));
      if (slot < Math.max(1, nowSlot + 1)) return p;
      const out = new Map([...p].filter(([, f]) => f !== file));
      out.set(slot, file);
      return new Map([...out].sort((a, b) => a[0] - b[0]));
    });
  }

  function add(file: string) {
    setPins((p) => {
      if ([...p.values()].includes(file)) return p;
      // Two after the last pin, and never in a slot that has already played (mid-ride).
      const last = Math.max(nowSlot, ...p.keys());
      return new Map([...p, [last > 0 ? last + 2 : 1, file]]);
    });
    setQ("");
    setAdding(false);
  }

  async function start(blind: boolean) {
    setBusy(true);
    try {
      const go = blind ? new Map<number, string>() : pins;
      if (live && !blind) await player.replanJukebox(go, completions);
      else await player.startJukebox(go, completions);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const portals = shown.filter((r) => r.handoff?.kind === "portal").length;
  const cuts = shown.filter((r) => r.handoff?.kind === "cut").length;

  return (
    <div className="plan">
      <h2 className="serif plan-title">Plan the Jukebox</h2>
      <p className="mono">{live ? `NOW IN SLOT ${nowSlot} · ` : ""}PINNED SONGS KEEP THEIR TURN · SKIPS COUNT</p>
      <div className="plan-line">
        <span>Each song plays</span>
        <button className="word" onClick={() => setCompletions((c) => Math.max(1, c - 1))} aria-label="Fewer times">−</button>
        <span className="serif" style={{ fontSize: 22 }}>{completions}</span>
        <button className="word" onClick={() => setCompletions((c) => Math.min(5, c + 1))} aria-label="More times">+</button>
        <span>{completions === 1 ? "time" : "times"} through</span>
      </div>

      {adding ? (
        <>
          <label className="search">
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a song" aria-label="Find a song to pin" />
          </label>
          {found.map((g) => {
            const m = mainVersion(g);
            const gt = graph?.get(m.id);
            return (
              <button key={g.id} className="row plan-found" onClick={() => add(m.file)}>
                <span>
                  <div className="row-title">{displayName(g.name || m.title).title}</div>
                  <div className="row-note">
                    {g.versions.length} VERSION{g.versions.length === 1 ? "" : "S"}{gt ? ` · ${Math.round(gt.bpm)} BPM · ${gt.camelot}` : ""}
                  </div>
                </span>
              </button>
            );
          })}
          <button className="word" onClick={() => setAdding(false)}>Cancel</button>
        </>
      ) : (
        <>
          {error ? <p className="plan-error">{error}</p> : null}
          {waiting.length ? (
            <ul className="plan-rows">
              {waiting.map(([slot, file]) => {
                const t = byFile.get(file);
                const name = displayName(t ? t.groupName || t.title : file).title;
                return (
                  <li key={file} className="plan-row pinned">
                    <span className="mono plan-slot">{slot}</span>
                    <span style={{ minWidth: 0 }}>
                      <div className="row-title">{name}</div>
                      <div className="row-note">PINNED{live ? " · AFTER RE-PLAN" : ""}</div>
                    </span>
                    <span className="plan-moves">
                      <button className="word" onClick={() => unpin(file)} aria-label={`Unpin ${name}`}>×</button>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {!shown.length && !error ? (
            <p className="plan-empty">
              {live ? "Going in blind: each next song is picked as this one plays. Pin songs and Re-plan to plan from here."
                : pins.size ? "Planning…" : "Pin a song to a slot. The songs between are chosen so each one flows into the next."}
            </p>
          ) : null}
          <ol className="plan-rows">
            {shown.map((r) => {
              const t = byId.get(r.track);
              const gt = graph?.get(r.track);
              const file = fileOf(r.track);
              const playing = r.slot === nowSlot;
              const name = displayName(t ? t.groupName || t.title : r.track).title;
              return (
                <li key={r.slot} className={`plan-row${r.pinned ? " pinned" : ""}${playing ? " now" : ""}`}>
                  <span className="mono plan-slot">{r.slot}</span>
                  <span style={{ minWidth: 0 }}>
                    <div className="row-title">{name}</div>
                    <div className="row-note">
                      {playing ? "PLAYING · " : ""}{!r.pinned ? "BRIDGE" : r.slot <= nowSlot || (file && slotOf(file) != null) ? "PINNED" : "UNPINNED"}{gt ? ` · ${Math.round(gt.bpm)} BPM · ${gt.camelot}` : ""}
                    </div>
                    {r.handoff ? (
                      <div className={`row-note${r.handoff.kind === "portal" ? " portal" : " cut"}`}>
                        ↓ {r.handoff.kind === "portal" ? `PORTAL ${r.handoff.score.toFixed(2)}` : "CUT ON THE PHRASE"}
                      </div>
                    ) : null}
                  </span>
                  {r.pinned && file && r.slot > nowSlot && slotOf(file) != null ? (
                    <span className="plan-moves">
                      <button className="word" onClick={() => move(file, -1)} aria-label={`${name}: earlier`}>‹</button>
                      <button className="word" onClick={() => move(file, 1)} aria-label={`${name}: later`}>›</button>
                      <button className="word" onClick={() => unpin(file)} aria-label={`Unpin ${name}`}>×</button>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
          {shown.length ? <p className="mono">{portals} PORTAL{portals === 1 ? "" : "S"} · {cuts} CUT{cuts === 1 ? "" : "S"}</p> : null}
          <div className="plan-bar">
            <button className="word" onClick={() => setAdding(true)}>Pin a song</button>
            <button className="word on" disabled={busy || !canStart({ playing: !!live, error, asked: pins.size })} onClick={() => void start(false)}>{live ? "Re-plan" : "Start"}</button>
          </div>
          <div className="plan-bar">
            <button className="word" onClick={onClose}>Back</button>
            {!live ? <button className="word" disabled={busy} onClick={() => void start(true)}>Go in blind</button> : null}
          </div>
        </>
      )}
    </div>
  );
}
