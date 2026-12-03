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

from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from saics.mixwalk import MIN_DWELL_S, PORTAL_SCORE_MIN, TrackInfo
from saics.portals import camelot_compatible
from saics.schema import JukeboxIndex, JukeboxTrack

INDEX_FILE = "jukebox.json"
NO_BACK_TAIL_S = 60.0  # a song with no jump-back: its final stretch is its last minute
COMPLETIONS = 2  # owner's default; a setting (1-5)
BEAM = 256
CUT_TEMPO_SPAN = 0.08  # a cut's tempo term falls to 0 at an 8% tempo gap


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


# ── the planner ─────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class Handoff:
    """How the song in one slot hands off into the next slot's file."""

    kind: str  # portal | cut
    at: int  # exit bar in the outgoing song
    to_bar: int  # landing bar in the next one
    score: float
    pair: str
    offset_ms: float
    value: float  # portal: 1 + score; cut: [0, 1) from tempo, key and exits


@dataclass(frozen=True)
class Slot:
    slot: int  # 1-based queue position
    track: str
    pinned: bool
    land_bar: int  # where this song is entered
    handoff: Handoff | None  # into the next slot (None on the last planned slot)


@dataclass(frozen=True)
class Plan:
    slots: list
    repeats: bool  # the pool was too small: a song group appears twice
    completions: int

    def track_at(self, slot: int) -> str | None:
        for s in self.slots:
            if s.slot == slot:
                return s.track
        return None

    def at(self, slot: int) -> "Slot | None":
        for s in self.slots:
            if s.slot == slot:
                return s
        return None


def tempo_gap(a: float, b: float) -> float:
    """Relative tempo difference with half and double time folded in."""
    if a <= 0 or b <= 0:
        return 1.0
    return min(abs(a * r - b) / min(a * r, b) for r in (1.0, 2.0, 0.5))


def cut_value(x: TrackInfo, y: TrackInfo) -> float:
    tempo = max(0.0, 1.0 - tempo_gap(x.bpm, y.bpm) / CUT_TEMPO_SPAN)
    key = 1.0 if camelot_compatible(x.camelot, y.camelot) else 0.0
    return 0.5 * tempo + 0.4 * key + 0.1 * (1.0 if y.exits > 0 else 0.0)


def handoff(x: TrackInfo, land: int, y: TrackInfo, completions: int) -> Handoff:
    """The best hand-off from `x` (entered at `land`) into `y`, on x's final stretch."""
    ff = final_from(x)
    late = completions == 1 and land >= ff  # one pass that started inside the final stretch
    best = None
    for e in x.portals:
        if e.to != y.id or e.same_group or e.score < PORTAL_SCORE_MIN or not y.walkable:
            continue
        if not ff <= e.from_bar < x.n:
            continue
        if late and float(x.bar_t[e.from_bar] - x.bar_t[land]) < MIN_DWELL_S:
            continue
        if best is None or e.score > best.score:
            best = e
    if best is not None:
        return Handoff(
            "portal", best.from_bar, best.to_bar, float(best.score), best.pair,
            float(best.offset_ms), 1.0 + float(best.score),
        )  # fmt: skip
    at = cut_at(x)
    if late and at <= land:
        at = x.n
    return Handoff("cut", at, y.entries[0], 0.0, "cut", 0.0, cut_value(x, y))


def _key(t: TrackInfo) -> str:
    return t.group or t.id


def _check(graph: dict, pins: dict, current) -> None:
    for slot, tid in pins.items():
        if slot < 1:
            raise ValueError(f"slot {slot}: slots start at 1")
        t = graph.get(tid)
        if t is None:
            raise ValueError(f"{tid}: not in the portal graph")
        if not t.walkable:
            raise ValueError(f"{tid}: can't be walked (Lofi VHS or set aside)")
    order = sorted(pins)
    for a, b in zip(order, order[1:], strict=False):
        if b - a < 2:
            raise ValueError(f"slots {a} and {b}: pinned songs need a song between them")
    groups = [_key(graph[pins[s]]) for s in order]
    if len(set(groups)) != len(groups):
        raise ValueError("two pinned songs are versions of the same song")
    if current is not None:
        cs, ct, _ = current
        for s in order:
            if s < cs or (s == cs and pins[s] != ct):
                raise ValueError(f"slot {s} has already played (now at slot {cs})")


def plan_queue(
    graph: dict,
    pins: dict,
    completions: int = 2,
    current: tuple | None = None,
    beam: int = BEAM,
) -> Plan:
    """Fills the slots up to the last pin. `current` = (slot, track, landing bar) re-plans from
    the song playing, which stays as it is."""
    _check(graph, pins, current)
    start = current[0] if current is not None else 1
    last = max([start, *pins])
    pinned_groups = {_key(graph[t]) for t in pins.values()}
    walkable = sorted(i for i, t in graph.items() if t.walkable)
    cands = [i for i in walkable if _key(graph[i]) not in pinned_groups]
    cache: dict = {}

    def hand(x: str, land: int, y: str) -> Handoff:
        k = (x, land, y)
        if k not in cache:
            cache[k] = handoff(graph[x], land, graph[y], completions)
        return cache[k]

    # A state: (value, tempo gap, ids, lands, hand-offs, groups, repeats)
    if current is not None:
        cid, cland = current[1], current[2]
        states = [(0.0, 0.0, (cid,), (cland,), (), frozenset({_key(graph[cid])}), False)]
    elif 1 in pins:
        t = pins[1]
        states = [(0.0, 0.0, (t,), (0,), (), frozenset({_key(graph[t])}), False)]
    else:  # slot 1 is free: every song may start (pruned once the next hand-off is known)
        states = [(0.0, 0.0, (c,), (0,), (), frozenset({_key(graph[c])}), False) for c in cands]

    for slot in range(start + 1, last + 1):
        nxt = []
        if slot in pins:
            options = [pins[slot]]
        else:
            options = cands
        for st in states:
            val, gap, path, lands, hs, used, rep = st
            x = path[-1]
            for y in options:
                if slot not in pins and _key(graph[y]) in used:
                    continue
                h = hand(x, lands[-1], y)
                g = gap + tempo_gap(graph[x].bpm, graph[y].bpm)
                used2 = used | {_key(graph[y])}
                nxt.append(
                    (val + h.value, g, path + (y,), lands + (h.to_bar,), hs + (h,), used2, rep)
                )
        if not nxt:  # the pool is too small: allow a repeat (never the song before or after)
            after = _key(graph[pins[slot + 1]]) if slot + 1 in pins else None
            for st in states:
                val, gap, path, lands, hs, used, _ = st
                x = path[-1]
                for y in walkable:
                    if _key(graph[y]) in (_key(graph[x]), after):
                        continue
                    h = hand(x, lands[-1], y)
                    g = gap + tempo_gap(graph[x].bpm, graph[y].bpm)
                    nxt.append(
                        (val + h.value - 0.5, g, path + (y,), lands + (h.to_bar,), hs + (h,),
                         used | {_key(graph[y])}, True)
                    )  # fmt: skip
        nxt.sort(key=lambda s: (-s[0], s[1], s[2]))
        states = nxt[:beam]

    if not states:
        return Plan([], False, completions)
    _, _, path, lands, hs, _, rep = min(states, key=lambda s: (-s[0], s[1], s[2]))
    slots = [
        Slot(start + i, tid, (start + i) in pins, lands[i], hs[i] if i < len(hs) else None)
        for i, tid in enumerate(path)
    ]
    return Plan(slots, rep, completions)
