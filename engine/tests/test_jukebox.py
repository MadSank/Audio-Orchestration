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
