from collections import Counter

import pytest

from saics.round5 import ROUND5_PER_SONG, pick_portals, variant_trim


def test_variant_trims():
    # A at -14 dB, B at -18 dB: B is 4 dB quieter, so it is lifted.
    assert variant_trim("none", -14.0, -18.0) == 0.0
    assert variant_trim("half_slow", -14.0, -18.0) == pytest.approx(2.0)
    assert variant_trim("full_slow", -14.0, -18.0) == pytest.approx(4.0)
    # B 10 dB louder: half caps at 3 dB, full at 6 dB, both downwards.
    assert variant_trim("half_slow", -20.0, -10.0) == pytest.approx(-3.0)
    assert variant_trim("full_slow", -20.0, -10.0) == pytest.approx(-6.0)
    # Inside the deadband nothing moves.
    assert variant_trim("full_slow", -14.0, -14.3) == 0.0
    with pytest.raises(ValueError):
        variant_trim("loud", 0.0, -3.0)


def _row(i, step, phase=30.0, pair="verse → verse", owner=""):
    return {"from file": f"a{i % 37}.mp3", "to file": f"b{i % 41}.mp3", "from_s": "10",
            "to_s": "20", "loudness_step_db": str(step), "beat_phase_ms": str(phase),
            "pair": pair, "owner": owner}  # fmt: skip


def test_pick_portals_filters_and_balances():
    pairs = ["verse → verse", "inst → inst", "break → break", "chorus → chorus", "break → intro"]
    rows = [_row(i, (2.0 + i % 4) * (1 if i % 2 else -1), pair=pairs[i % 5]) for i in range(200)]
    rows += [
        _row(900, 0.5),
        _row(901, 7.0),
        _row(902, 3.0, phase=150.0),
        _row(903, 3.0, owner="ban"),
    ]
    got = pick_portals(rows, seed=1, n=20, louder_in=lambda r: float(r["loudness_step_db"]) > 0)
    assert len(got) == 20
    assert all(1.5 <= abs(float(r["loudness_step_db"])) <= 6.0 for r in got)
    assert all(float(r["beat_phase_ms"]) < 100 and r["owner"] != "ban" for r in got)
    assert sum(float(r["loudness_step_db"]) > 0 for r in got) == 10
    songs = Counter([r["from file"] for r in got] + [r["to file"] for r in got])
    assert max(songs.values()) <= ROUND5_PER_SONG
    assert max(Counter(r["pair"] for r in got).values()) <= 6
