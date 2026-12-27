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

import numpy as np

from saics.io import write_atomic
from saics.jumps import PACE
from saics.mixwalk import (
    MIN_DWELL_S,
    NEXT_REACH_BARS,
    NO_REPEAT_COUNT,
    PORTAL_SCORE_MIN,
    ForeverSteps,
    Move,
    TrackInfo,
)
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
    write_atomic(out, idx.model_dump_json(by_alias=True))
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


# ── the walk ────────────────────────────────────────────────────────────────


class JukeboxWalk:
    """Plays a plan (or Blind with none), one bar at a time, like mixwalk.MixWalk.step."""

    def __init__(
        self,
        graph: dict,
        plan: Plan | None,
        completions: int = COMPLETIONS,
        seed: int = 0,
        start: str | None = None,
        pace=PACE,
    ):
        self.graph, self.plan, self.completions, self.pace = graph, plan, completions, pace
        self.rng = np.random.default_rng(seed)
        self.forever = False
        self.history: list = []  # track per slot played, slot 1 first
        first = plan.slots[0] if plan is not None and plan.slots else None
        self.slot = first.slot if first is not None else 1
        tid = start or (first.track if first is not None else None)
        if tid is None:
            tid = sorted(i for i, t in graph.items() if t.walkable)[0]
        self._enter(tid, first.land_bar if first is not None and first.track == tid else 0)

    def _enter(self, tid: str, land: int) -> None:
        self.cur = self.graph[tid]
        self.land = land
        self.done = 0
        self.steps = ForeverSteps(self.cur, self.rng, pace=self.pace)
        if land > 0:
            self.steps.land(land)
        while len(self.history) < self.slot:
            self.history.append(None)
        self.history[self.slot - 1] = tid
        self._blind = None

    def _final(self) -> bool:
        return not self.forever and self.done >= self.completions - 1

    def target(self) -> tuple:
        """(next slot's file, hand-off from here): from the plan, else Blind."""
        nxt = self.plan.at(self.slot + 1) if self.plan is not None else None
        if nxt is not None:
            here = self.plan.at(self.slot)
            if here is not None and here.track == self.cur.id and here.land_bar == self.land:
                return nxt.track, here.handoff
            return nxt.track, handoff(self.cur, self.land, self.graph[nxt.track], self.completions)
        if self._blind is None:
            recent = {_key(self.graph[t]) for t in self.history[-NO_REPEAT_COUNT:] if t is not None}
            best = None
            for tid in sorted(self.graph):
                t = self.graph[tid]
                if not t.walkable or _key(t) in recent or _key(t) == _key(self.cur):
                    continue
                h = handoff(self.cur, self.land, t, self.completions)
                v = h.value + float(self.rng.uniform(0, 0.02))
                if best is None or v > best[0]:
                    best = (v, tid, h)
            if best is None:  # everything was played lately: any other song
                others = sorted(
                    i for i, t in self.graph.items() if t.walkable and _key(t) != _key(self.cur)
                )
                tid = others[0] if others else self.cur.id
                best = (0.0, tid, handoff(self.cur, self.land, self.graph[tid], self.completions))
            self._blind = (best[1], best[2])
        return self._blind

    def step(self, bar: int):
        """A Move (loop, or the hand-off), a Forever jump tuple, or None to carry on."""
        c = self.cur
        if bar >= c.n:
            if not self.forever:  # Forever holds the song without using up its completions
                self.done += 1
            if self.forever or self.done < self.completions:
                if self.forever:
                    self.steps.repeat_one()
                else:
                    self.steps.reset_bans()
                return Move("loop", c.id, 0, bar, "loop")
            tid, h = self.target()  # the planned exit didn't happen: cut at the end
            return Move("cut", tid, h.to_bar, bar, "cut")
        final = self._final()
        self.steps.stop_at = final_from(c) if final else None
        if final:
            tid, h = self.target()
            if bar == h.at:
                return Move(h.kind, tid, h.to_bar, bar, h.pair, h.score, h.offset_ms)
        self.steps.forever = self.forever  # only then: a completion must be able to come
        r = self.steps.step(bar)
        return None if r == "end" else r

    def skip(self, bar: int, hard: bool = False) -> Move:
        """Next: into the next slot's file. A portal within NEXT_REACH_BARS, else a cut on the
        next phrase (hard: the next downbeat), landing where a portal into it would."""
        tid, _ = self.target()
        c, t = self.cur, self.graph[tid]
        into = [
            e for e in c.portals if e.to == tid and not e.same_group and e.score >= PORTAL_SCORE_MIN
        ]
        if not hard:
            close = [e for e in into if bar < e.from_bar <= bar + NEXT_REACH_BARS]
            if close:
                e = max(close, key=lambda e: e.score)
                return Move("portal", tid, e.to_bar, e.from_bar, e.pair, e.score, e.offset_ms)
        land = max(into, key=lambda e: e.score).to_bar if into else t.entries[0]
        at = bar + 1 if hard else c.next_phrase(bar)
        return Move("cut", tid, land, at, "cut")

    def arrive(self, m: Move) -> None:
        if m.kind == "loop":
            self.steps.land(0)
            return
        self.slot += 1
        self._enter(m.to, m.to_bar)

    def restart(self) -> None:
        """Previous: the song from its top, completions back to 0."""
        self.done = 0
        self.steps.reset_bans()
        self.steps.land(0)

    def back(self) -> str:
        """Previous within 5 s: the previous slot's song from its top (slot 1: a restart)."""
        if self.slot <= 1:
            self.restart()
            return self.cur.id
        self.slot -= 1
        prev = self.plan.track_at(self.slot) if self.plan is not None else None
        tid = prev or self.history[self.slot - 1] or self.cur.id
        self._enter(tid, 0)
        return tid

    def replan(self, pins: dict) -> None:
        """A pin moved: re-plan every slot after this one; the song playing stays."""
        keep = {
            s: t for s, t in pins.items() if s > self.slot or (s == self.slot and t == self.cur.id)
        }
        self.plan = plan_queue(
            self.graph, keep, self.completions, current=(self.slot, self.cur.id, self.land)
        )
        self._blind = None


def jukebox_path(
    graph: dict,
    plan: Plan | None,
    songs: int,
    completions: int = COMPLETIONS,
    seed: int = 0,
    skips: dict | None = None,
) -> list:
    """Simulates a ride song by song (`skips`: slot -> bar where Next is pressed) and returns the
    moves: slot (of the song left), from, to, kind, at, to_bar."""
    w = JukeboxWalk(graph, plan, completions, seed)
    skips = dict(skips or {})
    log: list = []
    bar = w.land
    for _ in range(200000):
        if w.slot > songs:
            break
        if skips.get(w.slot) == bar:
            del skips[w.slot]
            r = w.skip(bar)
        else:
            r = w.step(bar)
        if isinstance(r, Move):
            log.append(
                {"slot": w.slot, "from": w.cur.id, "to": r.to, "kind": r.kind, "at": r.at,
                 "to_bar": r.to_bar}
            )  # fmt: skip
            w.arrive(r)
            bar = r.to_bar
        elif isinstance(r, tuple):
            bar = r[1] + 1
        else:
            bar += 1
    return log


# ── printing (saics plan) ───────────────────────────────────────────────────


def resolve_pin(name: str, files: dict) -> str:
    """A track id from part of its file name (an exact file name, without extension, wins)."""
    q = name.lower()
    stems = {tid: Path(f).stem.lower() for tid, f in files.items()}
    exact = [tid for tid, s in stems.items() if s == q]
    hits = exact or [tid for tid, f in files.items() if q in Path(f).name.lower()]
    if len(hits) == 1:
        return hits[0]
    if not hits:
        raise ValueError(f"no song matches {name!r}")
    names = ", ".join(sorted(Path(files[t]).name for t in hits)[:8])
    raise ValueError(f"{name!r} matches several songs: {names}")


def format_plan(plan: Plan, graph: dict, files: dict) -> list:
    """One line per slot, then 'N portals, M cuts'."""
    lines = []
    kinds = {"portal": 0, "cut": 0}
    for s in plan.slots:
        t = graph[s.track]
        h = s.handoff
        if h is None:
            out = "-"
        elif h.kind == "portal":
            out = f"portal {h.score:.2f} @bar {h.at} -> bar {h.to_bar}"
        else:
            out = f"cut @bar {h.at}"
        if h is not None:
            kinds[h.kind] += 1
        role = "pinned" if s.pinned else "bridge"
        name = Path(files.get(s.track, s.track)).name
        lines.append(f"{s.slot:>3}  {role:<6}  {name:<48}  {t.bpm:6.1f} {t.camelot:<3}  {out}")
    p, c = kinds["portal"], kinds["cut"]
    lines.append(f"{p} portal{'s' * (p != 1)}, {c} cut{'s' * (c != 1)}")
    if plan.repeats:
        lines.append("(the library is too small for this plan without repeating a song)")
    return lines
