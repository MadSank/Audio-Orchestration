"""Planned Jukebox: the Infinite Jukebox with portals, and a queue with pinned songs.

Design: docs/superpowers/specs/2026-12-03-planned-jukebox-design.md. The phone's Jukebox.kt
mirrors this file; keep the two in step.

* A song plays with its Forever jumps; reaching its end is a completion: it goes back to its top
  and every jump is allowed again. After `completions` of them the song is over.
* The owner pins files to slots; slots count songs (an ending or a skip moves on one). The
  planner fills the other slots with bridges so each hand-off is a portal where it can be,
  else a cut between close tempos and keys.
* Hand-offs happen on the song's final stretch (the bars after its last jump-back) on its last
  pass, so a song always sounds finished.
"""

from datetime import UTC, datetime
from pathlib import Path

from saics.mixwalk import TrackInfo
from saics.schema import JukeboxIndex, JukeboxTrack

INDEX_FILE = "jukebox.json"
NO_BACK_TAIL_S = 60.0  # a song with no jump-back: its final stretch is its last minute


def last_back(t: TrackInfo) -> int | None:
    """The walk's last jump-back bar, as ForeverSteps finds it."""
    if not t.loopable:
        return None
    outro = t.outro_bar or t.n
    back = [j for j in t.jumps if j[1] < j[0] <= outro]
    rep = [j[0] for j in back if j[3] == "repeat"]
    brk = [j[0] for j in back if j[3] == "break"]
    return max(rep) if rep else (max(brk) if brk else None)


def final_from(t: TrackInfo) -> int:
    """First bar of the final stretch: after the last jump-back, else the last minute."""
    lb = last_back(t)
    if lb is not None:
        return min(lb + 1, t.n)
    start = float(t.bar_t[t.n]) - NO_BACK_TAIL_S
    for b in range(t.n):
        if float(t.bar_t[b]) >= start:
            return b
    return 0


def cut_at(t: TrackInfo) -> int:
    """A planned cut's exit: the final stretch's last phrase before the outro, else the end."""
    end = t.outro_bar or t.n
    phrases = [b for b in range(final_from(t), end) if t.is_phrase(b)]
    return phrases[-1] if phrases else t.n


def bar_seconds(t: TrackInfo) -> float:
    return float(t.bar_t[t.n] - t.bar_t[0]) / max(1, t.n)


def write_index(folder, graph: dict) -> JukeboxIndex:
    """Writes `<folder>/.saics/jukebox.json` from a walk graph (mixwalk.load_walk_graph)."""
    idx = JukeboxIndex(
        generated=datetime.now(UTC).isoformat(timespec="seconds"),
        tracks={
            tid: JukeboxTrack(
                final_from=final_from(t), cut_at=cut_at(t), bar_s=round(bar_seconds(t), 4)
            )
            for tid, t in graph.items()
        },
    )
    out = Path(folder) / ".saics" / INDEX_FILE
    out.write_text(idx.model_dump_json(by_alias=True), encoding="utf-8")
    return idx


def read_index(folder) -> JukeboxIndex | None:
    """None when missing or another schema (the planner then uses the whole song)."""
    p = Path(folder) / ".saics" / INDEX_FILE
    try:
        return JukeboxIndex.model_validate_json(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
