"""Owner, 2026-12-25: in Forever a used jump stays used until the song has finished, then all of
them are back. Owner, 2026-12-20: each of the first three runs through a song has a jump."""

import numpy as np

from saics.jumps import FIRST_RUNS, forever_path
from saics.mixwalk import ForeverSteps, MixWalk, TrackInfo
from saics.schema import Jump, Section

BAR_T = np.arange(65) * 4.0  # 64 bars of 4 s: 256 s
SECTIONS = [(8 * k, 8 * k + 8, g, "s") for k, g in enumerate([0, 1, 0, 1, 2, 0, 1, 3])]


def track(jumps, loopable=True):
    js = [(a, b, s, "repeat", f"{a} → {b}") for a, b, s in jumps]
    return TrackInfo("a", "g", BAR_T, SECTIONS, js, [], outro_bar=56, loopable=loopable)


def runs(t, seed, count, limit_s=20000.0):
    """The jumps taken in each run through the song (top to end), and the time played."""
    w = ForeverSteps(t, np.random.default_rng(seed))
    w.forever = True
    out, bar = [[]], 0
    while len(out) <= count and w.time < limit_s:
        r = w.step(bar)
        if r == "end":
            w.repeat_one()
            out.append([])
            bar = 0
        elif r is None:
            bar += 1
        else:
            out[-1].append((w.time, r[0], r[1]))
            bar = r[1] + 1
    return out, w.time


def test_used_jumps_come_back_only_when_the_song_has_finished():
    for seed in range(10):
        got, _ = runs(track([(52, 20, 0.9)]), seed, 4)
        assert [len(r) for r in got[:4]] == [1] * 4, "once a run, and back in the next one"
        got, _ = runs(track([(52, 20, 0.9), (30, 10, 0.9), (44, 28, 0.9)]), seed, 4)
        assert len(got) == 5
        for run in got[:4]:
            names = [x[1:] for x in run]
            assert (52, 20) in names and len(set(names)) == len(names), names


def test_a_short_loop_is_not_circled():
    got, _ = runs(track([(52, 46, 0.9)]), 0, 4)  # 24 s
    assert len(got) == 5 and all(len(r) == 1 for r in got[:4])


def test_the_first_three_runs_always_have_a_jump():
    # Only forward jumps, so nothing keeps the ending away: pacing alone often misses them.
    for jumps in ([(16, 40, 0.8)], [(18, 34, 0.8), (3, 19, 0.7)], [(30, 60, 0.8)]):
        for seed in range(30):
            got, _ = runs(track(jumps), seed, 5)
            assert all(got[:FIRST_RUNS]), (jumps, seed, got)


def test_later_runs_may_go_without():
    # 40 s in: some runs are not due a jump yet when it passes (PACE)
    got = [runs(track([(10, 34, 0.8)]), seed, 8)[0] for seed in range(30)]
    assert any(not r for g in got for r in g[FIRST_RUNS:8])


def test_a_song_marked_not_loopable_still_reaches_its_end():
    for seed in range(10):
        got, t = runs(track([(52, 20, 0.9)], loopable=False), seed, 3)
        assert len(got) == 4 and all(len(r) <= 1 for r in got), got


def test_a_poor_jump_is_still_never_forced():
    got, _ = runs(track([(16, 40, 0.5)]), 0, 3)
    assert not any(got)


def test_not_in_forever_nothing_changes():
    w = ForeverSteps(track([(52, 20, 0.9)]), np.random.default_rng(0))
    assert isinstance(w.step(52), tuple)
    w.time += 500
    assert w.step(52) is None


def test_the_offline_render_follows_the_same_rules():
    jumps = [Jump(from_beat=64, to_beat=160, from_bar=16, to_bar=40, score=0.8, kind="repeat",
                  xfade_ms=30, label="x → y", context=0.9, lyric=1.0, distance_s=96.0)]  # fmt: skip
    secs = [Section(start_bar=a, end_bar=b, group=g) for a, b, g, _ in SECTIONS]
    for seed in range(20):
        _, log = forever_path(BAR_T, secs, jumps, minutes=20, seed=seed, outro=56)
        per_run = [0]
        for e in log:
            if e["kind"] == "repeat_one":
                per_run.append(0)
            else:
                per_run[-1] += 1
        assert all(per_run[:FIRST_RUNS]), log
    back = [Jump(from_beat=208, to_beat=80, from_bar=52, to_bar=20, score=0.9, kind="repeat",
                 xfade_ms=30, label="y → x", context=0.9, lyric=1.0, distance_s=128.0)]  # fmt: skip
    _, log = forever_path(BAR_T, secs, back, minutes=60, seed=0, outro=56)
    kinds = [e["kind"] for e in log]
    assert len(kinds) > 8 and kinds == (["repeat", "repeat_one"] * len(kinds))[: len(kinds)]


def test_a_station_in_forever_gives_the_jumps_back_on_every_repeat():
    # 52 -> 46 keeps the ending away once a run; the others come too early for the pacing, so some
    # are always left and only the repeat itself can give 52 -> 46 back.
    t = track([(52, 46, 0.9), (4, 20, 0.9), (5, 21, 0.9)])
    w = MixWalk({"a": t}, "a", seed=1, forever=True)
    bar, per_run = 0, [[]]
    while len(per_run) < 6:
        r = w.step(bar)
        if isinstance(r, tuple):
            per_run[-1].append(r[0])
            bar = r[1] + 1
        elif r is None:
            bar += 1
        else:
            assert r.kind == "end"
            per_run.append([])
            bar = 0
    assert per_run[:5] == [[52]] * 5
