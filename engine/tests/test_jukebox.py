"""Planned Jukebox (docs/superpowers/specs/2026-12-03-planned-jukebox-design.md)."""

from types import SimpleNamespace

import numpy as np
import pytest

from saics import jukebox
from saics.mixwalk import ForeverSteps, TrackInfo

BAR_S = 2.0


def track(
    tid="a",
    n=64,
    group=None,
    jumps=None,
    outro=None,
    loopable=True,
    bpm=120.0,
    camelot="8A",
    portals=(),
    entries=(0,),
):
    """A synthetic song: n bars of 2 s, 16-bar sections, a repeat back-jump 47 -> 15 by default."""
    if jumps is None:
        jumps = [(47, 15, 0.9, "repeat", f"{tid}-back")]
    secs = [
        (s, min(s + 16, n), k, "chorus" if k % 2 else "verse")
        for k, s in enumerate(range(0, n, 16))
    ]
    edges = [
        SimpleNamespace(
            from_bar=f, to=to, to_bar=tb, score=sc, pair="chorus → chorus", same_group=False,
            offset_ms=0.0,
        )
        for f, to, tb, sc in portals
    ]  # fmt: skip
    return TrackInfo(
        id=tid,
        group=group or tid,
        bar_t=np.arange(n + 1) * BAR_S,
        sections=secs,
        jumps=list(jumps),
        portals=edges,
        entries=list(entries),
        outro_bar=outro,
        loopable=loopable,
        bpm=bpm,
        camelot=camelot,
    )


# ── Task 1: final stretch, cut bar, sidecar ─────────────────────────────────


def test_final_from_after_last_back():
    assert jukebox.final_from(track()) == 48


def test_final_from_without_back_jumps():
    assert jukebox.final_from(track(jumps=[])) == 34  # first bar starting at >= 68 s


def test_cut_at_last_phrase_before_outro():
    assert jukebox.cut_at(track(outro=60)) == 56


def test_stop_at_blocks_jumps():
    t = track(jumps=[(47, 15, 0.9, "repeat", "back"), (44, 10, 0.95, "repeat", "j2")])
    w = ForeverSteps(t, np.random.default_rng(3), pace=(1.0, 2.0), stop_at=40)
    bar = 0
    for _ in range(2000):
        r = w.step(bar)
        if r == "end":
            break
        if isinstance(r, tuple):
            assert bar < 40
            bar = r[1] + 1
        else:
            bar += 1


def test_reset_bans_reoffers_used_jump():
    t = track()
    w = ForeverSteps(t, np.random.default_rng(0))
    assert isinstance(w.step(47), tuple)  # the last chance, once
    assert w.step(47) is None
    w.reset_bans()
    assert isinstance(w.step(47), tuple)


def test_index_roundtrip(tmp_path):
    (tmp_path / ".saics").mkdir()
    g = {"a": track("a"), "b": track("b", jumps=[], outro=60)}
    idx = jukebox.write_index(tmp_path, g)
    back = jukebox.read_index(tmp_path)
    assert back is not None and back.tracks == idx.tracks
    assert back.tracks["a"].final_from == 48
    assert back.tracks["b"].cut_at == 56
    assert back.tracks["a"].bar_s == pytest.approx(2.0)


def test_read_index_missing_or_other_schema(tmp_path):
    assert jukebox.read_index(tmp_path) is None
    (tmp_path / ".saics").mkdir()
    (tmp_path / ".saics" / "jukebox.json").write_text('{"schema":"saics.jukebox/0"}', "utf-8")
    assert jukebox.read_index(tmp_path) is None


# ── Task 2: the planner ─────────────────────────────────────────────────────


def graph(*tracks):
    return {t.id: t for t in tracks}


def ids(plan):
    return [s.track for s in plan.slots]


def test_exact_length_chain():
    g = graph(
        track("A", portals=[(50, "X", 8, 0.8)]),
        track("X", portals=[(52, "B", 8, 0.8)]),
        track("Y"),
        track("Z"),
        track("B"),
    )
    p = jukebox.plan_queue(g, {1: "A", 3: "B"})
    assert ids(p) == ["A", "X", "B"]
    assert [s.handoff.kind for s in p.slots[:2]] == ["portal", "portal"]
    assert p.slots[0].handoff.at == 50 and p.slots[1].land_bar == 8
    assert p.slots[2].handoff is None
    assert [s.pinned for s in p.slots] == [True, False, True]


def test_best_scoring_chain_wins():
    g = graph(
        track("A", portals=[(50, "X", 8, 0.7), (51, "Y", 8, 0.9)]),
        track("X", portals=[(52, "B", 8, 0.7)]),
        track("Y", portals=[(52, "B", 8, 0.95)]),
        track("B"),
    )
    assert ids(jukebox.plan_queue(g, {1: "A", 3: "B"})) == ["A", "Y", "B"]


def test_portal_beats_cut():
    g = graph(
        track("A", portals=[(50, "X", 8, 0.65)]),
        track("X", bpm=126.0),
        track("Y"),  # perfect tempo and key, no portals
        track("B"),
    )
    p = jukebox.plan_queue(g, {1: "A", 3: "B"})
    assert ids(p) == ["A", "X", "B"]
    assert p.slots[0].handoff.kind == "portal" and p.slots[1].handoff.kind == "cut"


def test_cut_prefers_close_tempo_and_key():
    g = graph(track("A"), track("P"), track("Q", bpm=150.0, camelot="3B"), track("B"))
    p = jukebox.plan_queue(g, {1: "A", 3: "B"})
    assert ids(p) == ["A", "P", "B"]
    assert [s.handoff.kind for s in p.slots[:2]] == ["cut", "cut"]
    assert p.slots[0].handoff.at == jukebox.cut_at(g["A"]) == 60


def test_half_time_counts_as_close():
    g = graph(track("A"), track("H", bpm=60.0), track("F", bpm=100.0), track("B"))
    assert ids(jukebox.plan_queue(g, {1: "A", 3: "B"}))[1] == "H"


def test_portal_must_be_on_final_stretch():
    g = graph(track("A", portals=[(20, "X", 8, 0.9)]), track("X"), track("B"))
    p = jukebox.plan_queue(g, {1: "A", 3: "B"})
    assert p.slots[0].handoff.kind == "cut"


def test_completions_one_respects_landing():
    x = track("X", portals=[(52, "B", 8, 0.9), (60, "B", 4, 0.9)])
    b = track("B")
    assert jukebox.handoff(x, 50, b, 1).kind == "cut"  # 4 s and 20 s after landing
    x.portals.append(type(x.portals[0])(**{**vars(x.portals[0]), "from_bar": 63}))
    assert jukebox.handoff(x, 50, b, 1).kind == "cut"  # 26 s
    assert jukebox.handoff(x, 10, b, 1).kind == "portal"  # landed before the final stretch
    assert jukebox.handoff(x, 50, b, 2).kind == "portal"  # pass 2 starts at bar 0


def test_no_repeats_and_pins_not_bridges():
    g = graph(
        track("A", portals=[(50, "X1", 8, 0.9), (51, "A2", 8, 0.99)]),
        track("A2", group="A", portals=[(50, "Y", 8, 0.99)]),
        track("X1", group="x", portals=[(50, "X2", 8, 0.9), (51, "Z", 8, 0.6)]),
        track("X2", group="x", portals=[(50, "Y", 8, 0.9)]),
        track("Z", portals=[(50, "Y", 8, 0.6)]),
        track("Y", portals=[(50, "B", 8, 0.9)]),
        track("B"),
    )
    p = jukebox.plan_queue(g, {1: "A", 5: "B"})
    groups = [g[t].group for t in ids(p)]
    assert len(set(groups)) == len(groups)
    assert "A" not in groups[1:-1]


def test_pool_too_small_flags_repeats():
    g = graph(track("A"), track("C"), track("B"))
    p = jukebox.plan_queue(g, {1: "A", 5: "B"})
    assert len(p.slots) == 5 and ids(p)[0] == "A" and ids(p)[-1] == "B"
    assert p.repeats is True


def test_first_slot_planned_when_not_pinned():
    g = graph(track("X", portals=[(50, "B", 8, 0.9)]), track("Y"), track("Z"), track("B"))
    p = jukebox.plan_queue(g, {3: "B"})
    assert [s.slot for s in p.slots] == [1, 2, 3]
    assert ids(p)[1] == "X" and p.slots[1].handoff.kind == "portal"


def test_replan_keeps_current():
    g = graph(
        track("X", portals=[(50, "Y", 8, 0.9)]), track("Y"), track("Z"), track("W"), track("B")
    )
    p = jukebox.plan_queue(g, {5: "B"}, current=(2, "X", 50))
    assert (p.slots[0].slot, p.slots[0].track, p.slots[0].land_bar) == (2, "X", 50)
    assert (p.slots[-1].slot, p.slots[-1].track) == (5, "B")
    assert ids(p)[1] == "Y"


def test_moving_a_pin_replans():
    g = graph(*(track(i) for i in "AXYZWB"))
    p3 = jukebox.plan_queue(g, {1: "A", 3: "B"})
    p5 = jukebox.plan_queue(g, {1: "A", 5: "B"})
    assert len(p3.slots) == 3 and len(p5.slots) == 5
    assert all(s.handoff is not None for s in p5.slots[:-1]) and p5.slots[-1].handoff is None
    assert p5.slots[-1].track == "B" and p5.slots[-1].slot == 5


def test_replan_rejects_pin_in_the_past():
    g = graph(*(track(i) for i in "AXYB"))
    with pytest.raises(ValueError):
        jukebox.plan_queue(g, {1: "A", 4: "B"}, current=(2, "X", 0))
    with pytest.raises(ValueError):
        jukebox.plan_queue(g, {2: "A", 4: "B"}, current=(2, "X", 0))


def test_unknown_or_unwalkable_pin():
    g = graph(*(track(i) for i in "AXB"))
    with pytest.raises(ValueError, match="nope"):
        jukebox.plan_queue(g, {1: "A", 3: "nope"})
    g["B"].walkable = False
    with pytest.raises(ValueError, match="B"):
        jukebox.plan_queue(g, {1: "A", 3: "B"})


def test_adjacent_pins_rejected():
    g = graph(*(track(i) for i in "AXB"))
    with pytest.raises(ValueError):
        jukebox.plan_queue(g, {1: "A", 2: "B"})
    with pytest.raises(ValueError):
        jukebox.plan_queue(g, {0: "A", 2: "B"})
    g2 = graph(track("A"), track("A2", group="A"), track("X"))
    with pytest.raises(ValueError):
        jukebox.plan_queue(g2, {1: "A", 3: "A2"})


def test_deterministic():
    g = graph(*(track(i, bpm=120 + k) for k, i in enumerate("AXYZWVB")))
    assert jukebox.plan_queue(g, {1: "A", 5: "B"}) == jukebox.plan_queue(g, {1: "A", 5: "B"})
